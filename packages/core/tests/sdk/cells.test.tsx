// What a widget reads: plain values under the declared names, the cell behind
// each, and rows as `{ id, cells }`.
import { act, screen, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { defineGristWidget, gristCellText, type GristRow, type GristWidget, type StandardSchema } from "../../src/sdk"
import { storeGristValue } from "../../src/sdk/helpers/grist-cell"
import { createRowReader, sectionRows, tableRows } from "../../src/sdk/runtime/rows"
import { renderWithGrist } from "../../src/emulator/testing"
import { Names, tasks, widget, type Task } from "./cells-widget"

type W = ReturnType<typeof widget.useGrist>

/** The widget over `tasks`, drawing what `App` draws; `w()` is its last `useGrist()`. */
async function open(App: (props: { w: W }) => React.ReactNode = () => null) {
  let last: W | undefined
  const Probe = () => {
    last = widget.useGrist()
    return <App w={last} />
  }
  const { emulator } = renderWithGrist(<Probe />, {
    widget: widget as unknown as GristWidget,
    emulator: { document: tasks, widgetInteraction: { access_level: "full" } },
  })
  await waitFor(() => expect(last?.mappedRecords).toHaveLength(2))
  return { emulator, w: () => last! }
}

const reads = () => vi.spyOn(grist.docApi, "fetchSelectedTable" as never) as unknown as ReturnType<typeof vi.fn>

describe("a widget's rows", () => {
  it("gives each declared column its plain value, null where there is none, and the cell that says why", async () => {
    const { w } = await open()
    const [first, second] = w().mappedRecords!
    expect(first).toMatchObject({ id: 1, Title: "Ship", Due: "2026-01-05", Cost: 12.5, Owner: 2, Team: [1, 2] })
    expect(second).toMatchObject({ id: 2, Title: null, Due: null, Cost: null, Owner: null, Team: [] })
    expect(second!.cells).toMatchObject({
      Title: { kind: "hidden" },
      Due: { kind: "misfit", text: "soon" },
      Cost: { kind: "error", name: "ZeroDivisionError" },
      Owner: { kind: "empty" },
    })
    // A hidden cell is nothing for the reader to fix.
    expect(w().cellIssues.map((issue) => `${issue.rowId} ${issue.column}: ${issue.message}`)).toEqual([
      '2 Due: "soon" doesn\'t fit a Date column',
      "2 Cost: formula error (ZeroDivisionError)",
    ])
  })

  it("gives rows as { id, cells }, under any column id, the same for the section and the table", async () => {
    const { w } = await open()
    const [stored] = await w().fetchRows("Tasks")
    expect(Object.keys(stored!.cells).sort()).toEqual(["Cost", "Due", "Owner", "Team", "Title", "constructor"])
    expect(stored!.cells.constructor).toEqual({ kind: "text", value: "a" })
    expect(stored!.cells.toString).toBeUndefined()
    expect(stored!.cells.Owner).toEqual({ kind: "ref", value: 2, table: "People", shown: { kind: "text", value: "Marc" } })
    const [read] = await w().fetchRows()
    expect(read!.cells.Owner).toEqual(stored!.cells.Owner)
    expect(w().records![0]!.cells.Due).toEqual(stored!.cells.Due)
    expect(w().record).toBe(w().records![0])
  })

  it("gives a table's rows in Grist's order: as people moved them, then by id", () => {
    const rows = tableRows({ id: [3, 1, 2, 4], manualSort: [1, 3, 2, 2], Name: ["c", "a", "b", "d"] }, new Map())
    expect(rows.map((row) => gristCellText(row.cells.Name!))).toEqual(["c", "b", "d", "a"])
  })

  it("checks the record with the widget's schema, and takes what it makes of it", () => {
    const schema: StandardSchema = {
      "~standard": {
        version: 1,
        vendor: "test",
        validate: (record) =>
          (record as { Cost: number }).Cost < 0 ? { issues: [{ message: "must be positive", path: ["Cost"] }] } : { value: { ...(record as object), checked: true } },
      },
    }
    const read = createRowReader([{ name: "Cost", type: "Numeric" }], schema, () => {})
    const { mappedRecords, issues } = read({ record: null, records: { cells: { id: [1, 2], Cost: [2, -2] } }, mappings: { Cost: "Cost" } })
    expect(mappedRecords).toMatchObject([{ Cost: 2, checked: true }, { Cost: -2 }])
    expect(issues).toEqual([{ rowId: 2, column: "Cost", message: "must be positive", value: -2 }])
  })

  it("reads what a reference shows once something writes it, and not before", async () => {
    let draw = false
    const { w, emulator } = await open(({ w }) => (draw ? <Names of={w.mappedRecords as Task[] | null} /> : null))
    const spy = reads()
    await act(async () => {
      await grist.getTable!("Tasks").update({ id: 1, fields: { Cost: 1 } })
    })
    await waitFor(() => expect(w().mappedRecord?.Cost).toBe(1))
    expect(spy).not.toHaveBeenCalled()

    draw = true
    act(() => emulator.selectRow(2))
    expect(await screen.findByText("Marc,")).toBeTruthy()
    // From then on, a row waits for its names.
    const seen = new Set<string>()
    const look = () => seen.add(`${w().mappedRecords![0]!.Owner} ${gristCellText(w().mappedRecords![0]!.cells.Owner)}`)
    look()
    await act(async () => {
      await grist.getTable!("Tasks").update({ id: 1, fields: { Owner: 1 } })
      look()
    })
    expect(await screen.findByText("Léa,")).toBeTruthy()
    look()
    expect([...seen]).toEqual(["2 Marc", "1 Léa"])
    spy.mockRestore()
  })

  it("keeps up with changes that come faster than the names", async () => {
    const { w } = await open(({ w }) => <Names of={w.mappedRecords as Task[] | null} />)
    await screen.findByText("Marc,")
    const read = grist.docApi.fetchSelectedTable!.bind(grist.docApi)
    const slow = reads().mockImplementation(async (options: never) => {
      const rows = await read(options)
      await new Promise((done) => setTimeout(done, 60))
      return rows
    })
    const seen = new Set<unknown>()
    for (let cost = 100; cost < 110; cost++) {
      // One act each: React 18 renders at an act's end only.
      await act(async () => {
        await grist.getTable!("Tasks").update({ id: 1, fields: { Cost: cost } })
        await new Promise((done) => setTimeout(done, 30))
      })
      seen.add(w().mappedRecords![0]!.Cost)
    }
    expect(seen.size).toBeGreaterThan(3)
    await waitFor(() => expect(w().mappedRecords![0]!.Cost).toBe(109))
    slow.mockRestore()
  })

  it("stays on the new row when what the row before it shows comes late", async () => {
    const { w, emulator } = await open(({ w }) => <Names of={w.mappedRecords as Task[] | null} />)
    await screen.findByText("Marc,")
    const read = grist.docApi.fetchSelectedRecord!.bind(grist.docApi)
    const slow = vi.spyOn(grist.docApi, "fetchSelectedRecord").mockImplementation(async (...given) => {
      await new Promise((done) => setTimeout(done, 30))
      return read(...given)
    })
    await act(async () => {
      emulator.selectRow(2)
      await new Promise((done) => setTimeout(done, 5))
      emulator.selectRow("new")
      await new Promise((done) => setTimeout(done, 60))
    })
    expect(slow).toHaveBeenCalled()
    expect(w().mode).toBe("new-row")
    slow.mockRestore()
  })

  it("says why a list of references shows nothing, as a single one does", () => {
    const shown = (of: unknown) => {
      const columns = new Map(Object.entries({ Team: { type: "RefList:People", colRef: 1, displayColRef: 2 }, gristHelper_Display: { type: "Any", colRef: 2 } }))
      return gristCellText(tableRows({ id: [1], Team: [["L", 1, 2]], gristHelper_Display: [of] }, columns as never)[0]!.cells.Team!)
    }
    expect([["L", "Léa", "Marc"], ["E", "ZeroDivisionError"], ["C"], null].map(shown)).toEqual(["Léa, Marc", "#DIV/0!", "CENSORED", ""])
  })

  it("reads a list of references that Grist doesn't name as one, before 1.7.12, by what it shows", () => {
    const ask = vi.fn()
    const read = createRowReader(["Team"], undefined, ask)
    const cell = (sent: { cells: Record<string, unknown[]>; shown?: Record<string, unknown[]> }) => read({ record: null, records: sent, mappings: { Team: "Team" } }).mappedRecords![0]!
    const cells = { id: [1], Team: [["L", 1, 2]] }
    expect(gristCellText((cell({ cells }).cells as GristRow["cells"]).Team!)).toBe("1, 2")
    expect(ask).toHaveBeenCalled()
    const row = cell({ cells, shown: { id: [1], Team: [["L", "Léa", "Marc"]] } })
    const team = (row.cells as GristRow["cells"]).Team!
    expect(row.Team).toEqual([1, 2])
    expect(gristCellText(team)).toBe("Léa, Marc")
    // Written back, or compared with what the table holds, it is the same list of rows.
    for (const type of ["RefList:People", undefined]) expect(storeGristValue(team, type)).toEqual({ ok: true, stored: ["L", 1, 2] })
    // A formula's list of numbers shows itself.
    expect((cell({ cells, shown: cells }).cells as GristRow["cells"]).Team).toMatchObject({ kind: "list" })
  })

  it("reads one column under two names as each declares it", () => {
    for (const columns of [[{ name: "N", type: "Numeric" }, "A"], ["A", { name: "N", type: "Numeric" }]]) {
      const read = createRowReader(columns, undefined, () => {})
      const { mappedRecords, records, issues } = read({ record: null, records: { cells: { id: [1, 2], Real: ["abc", ["U", "1 day, 0:00:00"]] } }, mappings: { N: "Real", A: "Real" } })
      expect(mappedRecords![0]).toMatchObject({ N: null, A: "abc", cells: { N: { kind: "misfit" }, A: { kind: "text" } } })
      expect(records![0]!.cells.Real).toMatchObject({ kind: "misfit" })
      // A column that takes anything has nothing to say of what it holds.
      expect(issues.map((issue) => issue.column)).toEqual(["N", "N"])
    }
  })

  it("keeps every object whose content didn't change", async () => {
    const { w, emulator } = await open()
    const before = { records: w().records!, mapped: w().mappedRecords!, due: w().records![0]!.cells.Due }
    await act(async () => {
      await grist.getTable!("Tasks").update({ id: 1, fields: { Title: "Shipped" } })
    })
    await waitFor(() => expect(w().mappedRecords![0]!.Title).toBe("Shipped"))
    expect(w().records![1]).toBe(before.records[1])
    expect(w().mappedRecords![1]).toBe(before.mapped[1])
    expect(w().records![0]).not.toBe(before.records[0])
    expect(w().records![0]!.cells.Due).toBe(before.due)
    // The cursor moves: no row changed.
    const { records, mappedRecords, mappings } = w()
    act(() => emulator.selectRow(2))
    await waitFor(() => expect(w().record?.id).toBe(2))
    expect(w().records).toBe(records)
    expect(w().mappedRecords).toBe(mappedRecords)
    expect(w().mappings).toBe(mappings)
    // A column that isn't mapped: Grist sends the same rows again, and the new array is what tells.
    await act(async () => {
      await grist.getTable!("Tasks").update({ id: 1, fields: { constructor: "z" } })
    })
    await waitFor(() => expect(w().records).not.toBe(records))
    expect(w().records![0]).toBe(records![0])
    expect(w().mappedRecords).toBe(mappedRecords)
  })

  it("forgets a column that Grist no longer sends", () => {
    const read = createRowReader([], undefined, () => {})
    const columnsOf = (cells: Record<string, unknown[]>) => Object.keys(read({ record: null, records: { cells }, mappings: null }).records![0]!.cells)
    expect(columnsOf({ id: [1], A: ["a"], B: ["b"] })).toEqual(["A", "B"])
    expect(columnsOf({ id: [1], A: ["a"] })).toEqual(["A"])
  })

  it("writes its record back as it was read", async () => {
    const { w, emulator } = await open()
    const before = structuredClone(emulator.state.tables.get("Tasks")!.rows[0])
    await act(async () => {
      await w().updateRecord({ ...w().mappedRecord!, Due: "2026-01-06" })
    })
    expect(emulator.state.tables.get("Tasks")!.rows[0]).toEqual({ ...before, Due: 1767571200 + 86400 })
    await expect(w().updateRecord({ Due: "2026-02-30" })).rejects.toThrow("Due: not a day")
  })

  it("doesn't take a bare number for a day or a row: Grist says which cell is one", () => {
    const read = (type: string, raw: unknown) => sectionRows({ cells: { id: [1], A: [raw] } }, [{ name: "Mapped", type }], { Mapped: "A" })[0]!.cells.A
    expect(read("Date,DateTime", 1767571200)).toEqual({ kind: "misfit", text: "1767571200" })
    expect(read("Ref:People", 3)).toEqual({ kind: "misfit", text: "3" })
    expect(read("Date,DateTime", ["D", 1767571200, "Europe/Paris"])).toMatchObject({ kind: "datetime", timezone: "Europe/Paris" })
  })

  it("takes a test's rows as it reads them", async () => {
    let row: Task | null | undefined
    const Probe = () => {
      row = widget.useGrist().mappedRecord
      return null
    }
    renderWithGrist(<Probe />, { widget: widget as unknown as GristWidget, rows: [{ Title: "Ship", Due: "2026-01-05", Cost: 2, Owner: 1, Team: [1] }] })
    await waitFor(() => expect(row).toMatchObject({ Title: "Ship", Due: "2026-01-05", Cost: 2, Owner: 1, Team: [1] }))
  })

  it("refuses a column declared under the record's own names", () => {
    for (const name of ["id", "cells"]) expect(() => defineGristWidget({ columns: [{ name }] })).toThrow(`a column can't be declared as "${name}"`)
  })
})
