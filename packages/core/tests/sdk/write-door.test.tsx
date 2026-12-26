// The door every record goes through on its way to Grist (ADR 0037): what the
// widgets used to lose, a date out of range, a number typed as text, a colleague's
// change, a hidden cell, is refused before it leaves, and says why.
import { act, waitFor } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { GristWriteError, defineGristWidget, type GristWidget } from "../../src/sdk"
import { renderWithGrist } from "../../src/emulator/testing"
import { tasks, widget } from "./cells-widget"

type W = ReturnType<typeof widget.useGrist>

async function open(from = widget) {
  let last: W | undefined
  const Probe = () => {
    last = from.useGrist()
    return null
  }
  const { emulator } = renderWithGrist(<Probe />, { widget: from as unknown as GristWidget, emulator: { document: tasks, widgetInteraction: { access_level: "full" } } })
  await waitFor(() => expect(last?.mappedRecords).toHaveLength(2))
  /** The row as Grist stores it. */
  const stored = (id: number, tableId = "Tasks") => emulator.state.tables.get(tableId)!.rows.find((row) => row.id === id)
  /** What someone else writes meanwhile. */
  const colleague = (fields: Record<string, unknown>) => grist.docApi.applyUserActions([["UpdateRecord", "Tasks", 1, fields]])
  /** The columns the person maps, and the row they then have. */
  const map = async (mappings: Record<string, string | string[]>) => {
    act(() => emulator.setColumnMappings({ Title: "Title", Due: "Due", Cost: "Cost", Owner: "Owner", ...mappings }))
    await waitFor(() => expect(last?.mappings).toMatchObject(mappings))
    await waitFor(() => expect(last?.mappedRecord?.Title).toBeTruthy())
  }
  return { w: () => last!, stored, colleague, map }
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
    expect(said(await refused(() => w().table.create([{ fields: { Title: "a" } }, { fields: { Owner: 0 } }])))).toEqual(["invalid", "Owner: not a row id: `null` empties it"])
    expect(said(await refused(() => w().getTable("People").upsert({ require: { Name: 3 } })))).toEqual(["invalid", "Name: not text"])
    expect(said(await refused(() => w().table.update({ id: 1, fields: { gristHelper_Display: "x", Nowhere: 1 } })))).toEqual([
      "invalid",
      "gristHelper_Display: a formula computes it; Nowhere: no such column, or the access rules hide it",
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

describe("a table the access rules hide", () => {
  it("takes a new row, as a form's, and an update of it says why it can't be made", async () => {
    const { w, stored } = await open()
    const { fetchTable } = grist.docApi
    // What Grist answers someone who can add to Tasks, and not read it.
    grist.docApi.fetchTable = async (id) => {
      const table = await fetchTable(id)
      return id === "_grist_Tables" ? { ...table, tableId: table.tableId!.map((name) => (name === "Tasks" ? "" : name)) } : table
    }
    try {
      await act(() => w().table.create({ fields: { Title: "2026-03-16", Due: "2026-03-16", Owner: 1, Team: [2] } }))
      expect(stored(3)).toMatchObject({ Title: "2026-03-16", Due: 1773619200, Owner: 1, Team: ["L", 2] })
      expect((await refused(() => w().updateRecord(3, { Title: "x" }))).message).toBe("No table Tasks, or the access rules hide it.")
    } finally {
      grist.docApi.fetchTable = fetchTable
    }
  })
})

describe("a row looked for", () => {
  it("is not another one, when a value it is looked for by is undefined", async () => {
    const { w, stored } = await open()
    await act(() => w().table.upsert({ require: { Owner: 2, Title: undefined }, fields: { Cost: 99 } }))
    expect(stored(1)).toMatchObject({ Owner: 2, Title: "Ship", Cost: 12.5 })
    expect(stored(3)).toMatchObject({ Owner: 2, Title: "", Cost: 99 })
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

describe("a column under another name", () => {
  it("is compared whichever name `seen` has for it", async () => {
    const { w, stored, map } = await open()
    await map({ Title: "constructor" })
    const row = w().mappedRecord!
    await act(() => w().table.update({ id: 1, fields: w().mapBack({ ...row, Title: "b" }) }, { seen: row }))
    expect((await refused(() => w().table.update({ id: 1, fields: { constructor: "c" } }, { seen: row }))).reason).toBe("conflict")
    await act(() => w().updateRecord({ Title: "c" }, { seen: w().record! }))
    expect(stored(1)).toMatchObject({ constructor: "c", Title: "Ship" })
  })

  it("keeps the change made under one of its two names, and a name for several columns gives them all back", async () => {
    const { w, stored, map } = await open()
    await map({ Extra: ["Title", "constructor"] })
    await act(() => w().addRecord({ ...w().mappedRecord!, Title: "Copy" }))
    expect(stored(3)).toMatchObject({ Title: "Copy", constructor: "a", Cost: 12.5 })
  })
})

describe("a column whose type the widget doesn't say", () => {
  it("isn't taken for changed when it holds what doesn't fit it, which reads as text there", async () => {
    const { w, stored } = await open(defineGristWidget({ requiredAccess: "full", columns: [{ name: "Due" }] }) as unknown as typeof widget)
    const second = w().records![1]!
    expect(second.cells.Due).toEqual({ kind: "text", value: "soon" })
    await act(() => w().updateRecord(2, { Due: "2026-03-16" }, { seen: second }))
    expect(stored(2)).toMatchObject({ Due: 1773619200 })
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

  it("is written whole in a new row, in another, and over what has changed since", async () => {
    const { w, stored } = await open()
    const [first, second] = w().mappedRecords!
    const values = { Due: 1767571200, Cost: 12.5, Owner: 2, Team: ["L", 1, 2] }
    await act(() => w().addRecord({ ...first!, Title: "Copy" }))
    expect(stored(3)).toMatchObject({ ...values, Title: "Copy" })
    await act(() => w().updateRecord(3, { Title: "Edited", Due: null, Team: null }))
    await act(() => w().updateRecord(3, { ...first! }))
    expect(stored(3)).toMatchObject({ ...values, Title: "Ship" })
    // An undo: the row as it was before.
    await act(() => w().updateRecord(1, { Title: "Edited", Cost: 0 }))
    await act(() => w().updateRecord(1, first!))
    expect(stored(1)).toMatchObject({ ...values, Title: "Ship" })
    // What can't be read can't be copied, and says so.
    expect(said(await refused(() => w().addRecord({ ...second! })))).toEqual(["invalid", "Title: not a value: CENSORED; Cost: not a value: #DIV/0!"])
    // A text that a column of dates holds is no date there either.
    await act(() => w().addRecord({ ...second!, Title: "Copy", Cost: 1 }))
    expect(stored(4)).toMatchObject({ Title: "Copy", Due: "soon" })
    // Without it, as the docs say.
    await act(() => w().table.create({ fields: { ...w().mapBack({ ...second!, Title: "Copy", Cost: 1 }), Due: null } }))
    expect(stored(5)).toMatchObject({ Title: "Copy", Due: null })
  })

  it("leaves a colleague's change where the person changed nothing, with `seen`", async () => {
    const { w, stored, colleague } = await open()
    const row = w().mappedRecord!
    await act(() => colleague({ Due: 86400 }))
    await act(() => w().updateRecord({ ...row, Title: "Mine" }, { seen: row }))
    expect(stored(1)).toMatchObject({ Title: "Mine", Due: 86400 })
  })
})

describe("a list of rows", () => {
  it("keeps each change, in a column that one of the rows leaves alone", async () => {
    const { w, stored } = await open()
    await act(() => w().addRecord({ ...w().mappedRecord! }))
    await waitFor(() => expect(w().mappedRecords).toHaveLength(3))
    const rows = w().mappedRecords!.filter((row) => row.id !== 2)
    await act(() => w().table.update(rows.map((row) => ({ id: row.id, fields: w().mapBack({ ...row, Cost: row.id === 3 ? 7 : row.Cost }) })), { seen: rows }))
    expect([stored(1)!.Cost, stored(3)!.Cost]).toEqual([12.5, 7])
  })
})

describe("several changes in one", () => {
  it("point at a row they add, from a reference that was empty too, and go to Grist as one", async () => {
    const { w, stored } = await open()
    await act(() => w().updateRecord(1, { Owner: null }))
    const { applyUserActions } = grist.docApi
    const sent: unknown[] = []
    grist.docApi.applyUserActions = async (actions, options) => {
      sent.push(actions)
      return applyUserActions(actions, options)
    }
    try {
      let ids: number[] = []
      await act(async () => {
        ids = await w().write(({ add, update, remove }) => {
          const ada = add("People", { Name: "Ada" })
          add("Tasks", { Title: "Hers", Owner: ada, Due: "2026-03-16" })
          update("Tasks", 1, { Owner: ada, Title: "Ship" })
          remove("People", 2)
        })
      })
      expect(ids).toEqual([3, 3])
      expect(sent).toHaveLength(1)
    } finally {
      grist.docApi.applyUserActions = applyUserActions
    }
    expect(stored(3, "Tasks")).toMatchObject({ Title: "Hers", Owner: 3, Due: 1773619200 })
    expect(stored(1)).toMatchObject({ Owner: 3 })
    expect(stored(2, "People")).toBeUndefined()
  })

  it("hold what they were given, whatever becomes of it: a date moved on for the next row, a list filled later", async () => {
    const { w, stored } = await open()
    await act(() => w().applyActions([["AddColumn", "People", "Since", { type: "DateTime:UTC", isFormula: false }]]))
    const [since, team] = [new Date("2026-01-05T00:00:00Z"), [1]]
    await act(async () => {
      await w().write(({ add }) => {
        for (const Name of ["Ada", "Bo"]) {
          add("People", { Name, Since: since })
          since.setUTCDate(since.getUTCDate() + 7)
        }
      })
      const adding = w().table.create({ fields: { Title: "Hers", Team: team } })
      team.push(2)
      await adding
    })
    expect([stored(3, "People"), stored(4, "People")]).toMatchObject([{ Since: 1767571200 }, { Since: 1768176000 }])
    expect(stored(3)).toMatchObject({ Team: ["L", 1] })
  })

  it("are all refused when one is: hidden, changed since, gone, or a new row where there is no reference to it", async () => {
    const { w, stored, colleague } = await open()
    const [first, second] = w().records!
    await act(() => colleague({ Cost: 7 }))
    const beside = (change: Parameters<W["write"]>[0]) => async () =>
      said(
        await refused(() =>
          w().write((writes) => {
            writes.add("People", { Name: "Nobody" })
            return change(writes)
          })
        )
      )
    expect(await beside(({ add }) => add("Tasks", { Title: second!.cells.Title }))()).toEqual(["invalid", "Title: not a value: CENSORED"])
    expect(await beside(({ update }) => update("Tasks", 2, { Title: "Mine" }))()).toEqual(["hidden", "Title: the access rules hide it"])
    expect(await beside(({ update }) => update("Tasks", 1, { Cost: 1 }, { seen: first }))()).toEqual(["conflict", "Cost: it changed meanwhile, and is now 7"])
    // A new row is no value the colleague wrote, not even over a reference they emptied.
    await act(() => colleague({ Owner: 0 }))
    expect(await beside(({ add, update }) => update("Tasks", 1, { Owner: add("People", {}) }, { seen: first }))()).toEqual(["conflict", "Owner: it changed meanwhile, and is now empty"])
    // Theirs lands while the write reads another table: the section's rows are compared last.
    const now = await w().fetchRows("Tasks")
    const [person] = await w().fetchRows("People")
    const { fetchTable } = grist.docApi
    grist.docApi.fetchTable = async (tableId) => {
      if (tableId === "People") {
        // Long after a read of the section made beside this one would have ended.
        await new Promise((done) => setTimeout(done))
        await colleague({ Cost: 8 })
      }
      return fetchTable(tableId)
    }
    try {
      const both: Parameters<W["write"]>[0] = ({ update }) => {
        update("People", 1, { Name: "Mine" }, { seen: person })
        update("Tasks", 1, { Cost: 1 }, { seen: now[0] })
      }
      expect(await beside(both)()).toEqual(["conflict", "Cost: it changed meanwhile, and is now 8"])
    } finally {
      grist.docApi.fetchTable = fetchTable
    }
    expect(await beside(({ update }) => update("Tasks", 9, { Cost: 1 }, { seen: { id: 9, cells: first!.cells } }))()).toEqual(["refused", "Row 9 isn't in the table any more."])
    // It has a number of its own, which Grist would keep: in another column, in a list, or as the row of another write.
    const newRow = (table: string) => `a new row of ${table}, which only a Ref column to ${table} takes, in the write that adds it`
    let ada: unknown
    await act(() => w().write(({ add }) => void (ada = add("People", { Name: "Ada" }))))
    expect(await beside(({ add }) => add("Tasks", { Owner: ada }))()).toEqual(["invalid", `Owner: ${newRow("People")}`])
    expect(said(await refused(() => w().addRecord({ Owner: ada as never })))).toEqual(["invalid", `Owner: ${newRow("People")}`])
    expect(await beside(({ add }) => add("Tasks", { Cost: add("People", {}), Team: [add("People", {})] }))()).toEqual(["invalid", `Cost: ${newRow("People")}; Team: ${newRow("People")}`])
    expect(await beside(({ add }) => add("Tasks", { Owner: add("Tasks", {}) }))()).toEqual(["invalid", `Owner: ${newRow("Tasks")}`])
    // The function's own mistake, and one that would write later, or never.
    const broken = () => {
      throw new TypeError("a mistake of its own")
    }
    expect(await beside(broken)()).toEqual(["refused", "a mistake of its own"])
    expect((await beside((async () => {}) as never)())[1]).toContain("its function is async")
    expect(stored(4, "People")).toBeUndefined()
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
      () => w().getTable("Nowhere").destroy(1, { alert: false }),
      () => w().applyActions([["UpdateRecord", "Nowhere", 1, {}]], { alert: false }),
      () => w().uploadAttachment(new Blob(["x"]), { alert: false }),
    ]) {
      await refused(write)
      expect([w().actionStatus, w().actionError]).toEqual(["idle", null])
    }
    await act(() => w().table.update({ id: 1, fields: { Cost: 2 } }, { alert: false }))
    expect(stored(1)).toMatchObject({ Cost: 2 })
  })
})
