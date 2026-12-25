// The door every record goes through on its way to Grist (ADR 0037): what the
// kit used to lose, a date out of range, a number typed as text, a colleague's
// change, a hidden cell, is refused before it leaves, and says why.
import { act, waitFor } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { GristWriteError, defineGristWidget, type GristWidget } from "../../src/sdk"
import { renderWithGrist } from "../../src/emulator/testing"
import { tasks, widget } from "./cells-widget"

type W = ReturnType<typeof widget.useGrist>

async function open() {
  let last: W | undefined
  const Probe = () => {
    last = widget.useGrist()
    return null
  }
  const { emulator } = renderWithGrist(<Probe />, { widget: widget as unknown as GristWidget, emulator: { document: tasks, widgetInteraction: { access_level: "full" } } })
  await waitFor(() => expect(last?.mappedRecords).toHaveLength(2))
  /** The row as Grist stores it. */
  const stored = (id: number, tableId = "Tasks") => emulator.state.tables.get(tableId)!.rows.find((row) => row.id === id)
  /** What someone else writes meanwhile. */
  const colleague = (fields: Record<string, unknown>) => grist.docApi.applyUserActions([["UpdateRecord", "Tasks", 1, fields]])
  return { w: () => last!, stored, colleague }
}

async function refused(write: () => Promise<unknown>): Promise<GristWriteError> {
  let error: unknown
  await act(async () => {
    error = await write().catch((err: unknown) => err)
  })
  expect(error).toBeInstanceOf(GristWriteError)
  return error as GristWriteError
}

const said = (error: GristWriteError) => [error.reason, error.message]

describe("a value its column doesn't take", () => {
  it("is refused before Grist stores something else, whichever method writes it", async () => {
    const { w, stored } = await open()
    const before = structuredClone(stored(1))
    expect(said(await refused(() => w().updateRecord({ Due: "2026-02-30", Cost: "1,234" as never })))).toEqual([
      "invalid",
      'Due: not a day between the years 1 and 9999, written "2026-01-05"; Cost: not a number',
    ])
    expect(said(await refused(() => w().table.update({ id: 1, fields: { Cost: "1,234" } })))).toEqual(["invalid", "Cost: not a number"])
    expect(said(await refused(() => w().table.create([{ fields: { Title: "a" } }, { fields: { Owner: "Marc" } }])))).toEqual(["invalid", "Owner: not a row id"])
    expect(said(await refused(() => w().getTable("People").upsert({ require: { Name: 3 } })))).toEqual(["invalid", "Name: not text"])
    expect(said(await refused(() => w().table.update({ id: 1, fields: { gristHelper_Display: "x", Nowhere: 1 } })))).toEqual([
      "invalid",
      "gristHelper_Display: a formula computes it; Nowhere: no such column",
    ])
    expect(stored(1)).toEqual(before)
    expect(w().actionStatus).toBe("error")
  })

  it("is what a widget reads otherwise: a day, a list, a row's id, or a cell", async () => {
    const { w, stored } = await open()
    const cell = w().records![0]!.cells.Due
    await act(async () => {
      await w().table.update({ id: 2, fields: { Due: cell, Team: [2, 1], Owner: null, Cost: undefined } })
      await w().addRecord({ Title: "New", Due: "2026-03-16", Team: [1] })
    })
    expect(stored(2)).toMatchObject({ Due: 1767571200, Team: ["L", 2, 1], Owner: 0, Cost: ["E", "ZeroDivisionError"] })
    expect(stored(3)).toMatchObject({ Title: "New", Due: 1773619200, Team: ["L", 1] })
  })
})

describe("a cell that isn't the one the person saw", () => {
  it("is not written over, and its value now lets them choose", async () => {
    const { w, stored, colleague } = await open()
    const row = w().mappedRecord!
    await act(() => colleague({ Due: 86400, Cost: 7 }))

    // Only what is written is compared: Cost changed too.
    const error = await refused(() => w().updateRecord(row.id, { Due: "2026-01-09", Title: "Mine" }, { seen: row }))
    expect(said(error)).toEqual(["conflict", "Due: it changed meanwhile, and is now 1970-01-02"])
    expect(error.cells).toMatchObject([{ rowId: 1, column: "Due", now: { kind: "date", value: "1970-01-02" } }])
    expect(stored(1)).toMatchObject({ Due: 86400, Title: "Ship" })

    // Keep mine: the same call, now that they have seen what is there. Another change is still seen.
    const theirs = { id: row.id, cells: { ...row.cells, Due: error.cells[0]!.now } }
    await act(() => colleague({ Title: "Theirs" }))
    expect((await refused(() => w().updateRecord(row.id, { Due: "2026-01-09", Title: "Mine" }, { seen: theirs }))).cells.map((c) => c.column)).toEqual(["Title"])
    await act(() => w().updateRecord(row.id, { Due: "2026-01-09" }, { seen: theirs }))
    expect(stored(1)).toMatchObject({ Due: 1767916800, Title: "Theirs" })
  })

  it("is compared in any table, with rows matched by their ids", async () => {
    const { w, stored } = await open()
    const people = await w().fetchRows("People")
    await act(async () => {
      await grist.docApi.applyUserActions([["UpdateRecord", "People", 2, { Name: "Marcel" }]])
    })
    const rename = () => w().getTable("People").update([{ id: 1, fields: { Name: "Léo" } }, { id: 2, fields: { Name: "Max" } }], { seen: people })
    expect((await refused(rename)).cells).toMatchObject([{ rowId: 2, column: "Name", now: { value: "Marcel" } }])
    expect(stored(1, "People")).toMatchObject({ Name: "Léa" })
    // Two people who write the same thing lose nothing.
    await act(() => w().getTable("People").update({ id: 2, fields: { Name: "Marcel" } }, { seen: people }))
    // What `seen` doesn't say can't be compared.
    expect(said(await refused(() => w().getTable("People").update({ id: 1, fields: { Name: "x" } }, { seen: { id: 1, cells: {} } })))).toEqual(["invalid", "Name: `seen` doesn't say what it was"])
  })
})

describe("a cell the access rules hide", () => {
  it("is not updated, `seen` or not", async () => {
    const { w, stored } = await open()
    const error = await refused(() => w().updateRecord(2, { Title: "Mine" }))
    expect(said(error)).toEqual(["hidden", "Title: the access rules hide it"])
    expect(stored(2)).toMatchObject({ Title: ["C"] })
  })
})

describe("a record written back", () => {
  it("writes what changed, and leaves what couldn't be read", async () => {
    const { w, stored } = await open()
    const [, second] = w().mappedRecords!
    const before = structuredClone(stored(2))
    // Title is hidden there, Due says "soon" and Cost is an error: null in the record, all three.
    await act(() => w().updateRecord(2, { ...second!, Owner: 1 }))
    expect(stored(2)).toMatchObject({ Title: before!.Title, Due: before!.Due, Cost: before!.Cost, Owner: 1 })
  })
})

describe("one way to fail", () => {
  it("is Grist's own refusal too, and nobody has to await it", async () => {
    const { w } = await open()
    expect((await refused(() => w().table.update({ id: 9999, fields: { Cost: 1 } }))).reason).toBe("refused")
    expect((await refused(() => w().applyActions([["UpdateRecord", "Nowhere", 1, {}]]))).message).toContain("Nowhere")
    // An unhandled rejection would fail this file.
    await act(async () => {
      void w().addRecord({ Due: "soon" })
    })
    await waitFor(() => expect(w().actionError).toBe('Due: not a day between the years 1 and 9999, written "2026-01-05"'))
  })

  it("shows no alert when the caller shows the failure itself", async () => {
    const { w, stored } = await open()
    for (const write of [
      () => w().updateRecord({ Cost: "x" as never }, { alert: false }),
      () => w().addRecord({ Cost: "x" as never }, { alert: false }),
      () => w().table.create({ fields: { Cost: "x" } }, { alert: false }),
      () => w().table.update({ id: 9999, fields: { Cost: 1 } }, { alert: false }),
    ]) {
      await refused(write)
      expect([w().actionStatus, w().actionError]).toEqual(["idle", null])
    }
    await act(() => w().table.update({ id: 1, fields: { Cost: 2 } }, { alert: false }))
    expect(stored(1)).toMatchObject({ Cost: 2 })
  })

  it("refuses `seen` where rows aren't read as cells, rather than write without comparing", async () => {
    const plain = defineGristWidget({ requiredAccess: "full" })
    let last: ReturnType<typeof plain.useGrist> | undefined
    const Probe = () => {
      last = plain.useGrist()
      return null
    }
    renderWithGrist(<Probe />, { widget: plain as unknown as GristWidget, emulator: { document: tasks, widgetInteraction: { access_level: "full" } } })
    await waitFor(() => expect(last?.status).toBe("ready"))
    expect((await refused(() => last!.table.update({ id: 1, fields: { Cost: 1 } }, { seen: { id: 1, cells: {} } }))).reason).toBe("invalid")
  })
})
