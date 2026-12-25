import { describe, expect, it } from "vitest"

import {
  applyUserActions,
  createDocument,
  createEventBus,
  evaluateFormulas,
  getTable,
} from "../../src/emulator/core"

function makeFixture() {
  const bus = createEventBus()
  const state = createDocument({
    generatedAt: "2026-01-01T00:00:00.000Z",
    docName: "Doc",
    tables: {
      Tasks: {
        columns: {
          title: { type: "Text" },
          done: { type: "Bool" },
        },
        rows: [
          { id: 1, title: "Buy milk", done: false },
          { id: 2, title: "Ship SDK", done: true },
        ],
      },
    },
  })
  return { bus, state }
}

describe("action engine", () => {
  it("AddRecord allocates a new id and emits data-change", () => {
    const { bus, state } = makeFixture()
    const result = applyUserActions(state, bus, [
      ["AddRecord", "Tasks", null, { title: "New", done: false }],
    ])
    expect(result.retValues).toEqual([3])
    expect(state.tables.get("Tasks")!.rows.length).toBe(3)
    expect(bus.history()).toContainEqual({ type: "data-change", tableId: "Tasks" })
  })

  it("refuses a write to a column the table doesn't have, as Grist does", () => {
    const { bus, state } = makeFixture()
    for (const action of [
      ["UpdateRecord", "Tasks", 1, { title: "Ok", ghost: "boo" }],
      ["AddRecord", "Tasks", null, { ghost: "boo" }],
      ["BulkUpdateRecord", "Tasks", [1], { ghost: ["boo"] }],
      ["BulkAddRecord", "Tasks", [null], { ghost: ["boo"] }],
    ]) {
      expect(() => applyUserActions(state, bus, [action])).toThrow("[Sandbox] KeyError 'ghost'")
    }
    const tasks = state.tables.get("Tasks")!
    expect(tasks.columns.ghost).toBeUndefined()
    expect(tasks.rows.map((r) => r.title)).toEqual(["Buy milk", "Ship SDK"])
  })

  it("UpdateRecord mutates an existing row", () => {
    const { bus, state } = makeFixture()
    applyUserActions(state, bus, [["UpdateRecord", "Tasks", 1, { title: "Buy oat" }]])
    expect(state.tables.get("Tasks")!.rows[0].title).toBe("Buy oat")
  })

  it("stores a typed date as Grist does: a day in a Date column as seconds, any other text as it is", () => {
    const { bus, state } = makeFixture()
    applyUserActions(state, bus, [["AddColumn", "Tasks", "due", { type: "Date" }]])
    const write = (value: unknown) => {
      applyUserActions(state, bus, [["UpdateRecord", "Tasks", 1, { due: value }]])
      return state.tables.get("Tasks")!.rows[0].due
    }
    expect(write("2026-11-12")).toBe(1794441600)
    expect(write("1970-01-01")).toBe(0)
    expect(write("11/12/2026")).toBe("11/12/2026")
    expect(write("2026-02-31")).toBe("2026-02-31")
  })

  it("RemoveRecord drops the row and resets selection if needed", () => {
    const { bus, state } = makeFixture()
    state.selection.rowId = 1
    applyUserActions(state, bus, [["RemoveRecord", "Tasks", 1]])
    expect(state.tables.get("Tasks")!.rows.find((r) => r.id === 1)).toBeUndefined()
    expect(state.selection.rowId).toBe(2)
  })

  it("BulkAddRecord allocates ids for null entries", () => {
    const { bus, state } = makeFixture()
    const result = applyUserActions(state, bus, [
      ["BulkAddRecord", "Tasks", [null, null], { title: ["A", "B"], done: [false, false] }],
    ])
    expect(result.retValues[0]).toEqual([3, 4])
  })

  it("BulkUpdateRecord updates multiple rows", () => {
    const { bus, state } = makeFixture()
    applyUserActions(state, bus, [
      ["BulkUpdateRecord", "Tasks", [1, 2], { title: ["X", "Y"] }],
    ])
    expect(state.tables.get("Tasks")!.rows.map((r) => r.title)).toEqual(["X", "Y"])
  })

  it("AddColumn / RemoveColumn / RenameColumn mutate schema", () => {
    const { bus, state } = makeFixture()
    applyUserActions(state, bus, [["AddColumn", "Tasks", "priority", { type: "Choice" }]])
    expect(state.tables.get("Tasks")!.columns.priority).toEqual({ type: "Choice" })

    applyUserActions(state, bus, [["RenameColumn", "Tasks", "priority", "rank"]])
    expect(state.tables.get("Tasks")!.columns.rank).toEqual({ type: "Choice" })
    expect(state.tables.get("Tasks")!.columns.priority).toBeUndefined()

    applyUserActions(state, bus, [["RemoveColumn", "Tasks", "rank"]])
    expect(state.tables.get("Tasks")!.columns.rank).toBeUndefined()
  })

  it("emits user-action events for every applied action", () => {
    const { bus, state } = makeFixture()
    applyUserActions(state, bus, [
      ["AddRecord", "Tasks", null, { title: "X" }],
      ["UpdateRecord", "Tasks", 1, { done: true }],
    ])
    const userActions = bus.history().filter((e) => e.type === "user-action")
    expect(userActions).toHaveLength(2)
  })

  it("rejects unknown actions clearly", () => {
    const { bus, state } = makeFixture()
    expect(() => applyUserActions(state, bus, [["UnknownAction"] as unknown[]])).toThrow(
      "Not modelled by the emulator (try it in a real Grist): the user action UnknownAction"
    )
    // Grist converts every cell of the column.
    expect(() => applyUserActions(state, bus, [["ModifyColumn", "Tasks", "title", { type: "Int" }]])).toThrow("a change of a column's type")
  })

  it("adds a table's first columns with an upsert, and nothing of one that is refused", () => {
    const bus = createEventBus()
    const state = createDocument({ generatedAt: "", tables: { People: { rows: [] } } })
    const upsert = (...rows: [email: string, name: unknown][]) => () =>
      applyUserActions(state, bus, [["BulkAddOrUpdateRecord", "People", { Email: rows.map(([email]) => email) }, { Name: rows.map(([, name]) => name) }, {}]])
    expect(upsert(["a", "Ada"], ["b", ["l", "Ada"]])).toThrow("Not modelled by the emulator")
    expect(state.tables.get("People")).toEqual({ tableId: "People", rows: [], columns: {} })
    upsert(["a", "Ada"])()
    expect(state.tables.get("People")!.rows).toEqual([{ id: 1, Email: "a", Name: "Ada" }])
  })

  it("evaluates formula columns on insert and update", () => {
    const bus = createEventBus()
    const state = createDocument({
      generatedAt: "2026-01-01T00:00:00.000Z",
      docName: "X",
      tables: {
        T: {
          columns: {
            a: { type: "Numeric" },
            b: { type: "Numeric" },
            sum: {
              type: "Numeric",
              isFormula: true,
              formula: "$a + $b",
              formulaFn: (row) => Number(row.a ?? 0) + Number(row.b ?? 0),
            },
          },
          rows: [],
        },
      },
    })
    const sumCol = state.tables.get("T")!.columns.sum
    expect(sumCol.formula).toBe("$a + $b")
    expect(sumCol.inferredFormula).toBe("$a + $b")
    expect(typeof sumCol.formulaFn).toBe("function")

    applyUserActions(state, bus, [["AddRecord", "T", null, { a: 2, b: 3 }]])
    expect(state.tables.get("T")!.rows[0].sum).toBe(5)
    applyUserActions(state, bus, [["UpdateRecord", "T", 1, { a: 10 }]])
    expect(state.tables.get("T")!.rows[0].sum).toBe(13)
  })

  it("formulaFn without replica formula still stores inferredFormula placeholder", () => {
    const state = createDocument({
      generatedAt: "2026-01-01T00:00:00.000Z",
      docName: "Y",
      tables: {
        T: {
          columns: {
            x: { type: "Numeric" },
            y: {
              type: "Numeric",
              isFormula: true,
              formulaFn: (row) => Number(row.x ?? 0) * 2,
            },
          },
          rows: [{ id: 1, x: 4 }],
        },
      },
    })
    const y = state.tables.get("T")!.columns.y
    expect(y.formula).toBeUndefined()
    expect(y.inferredFormula).toBe("(emulator JavaScript formula)")
    const table = getTable(state, "T")
    evaluateFormulas(state, table, table.rows)
    expect(table.rows[0].y).toBe(8)
  })

  it("honours explicit inferredFormula when different from formula", () => {
    const state = createDocument({
      generatedAt: "2026-01-01T00:00:00.000Z",
      docName: "Z",
      tables: {
        T: {
          columns: {
            n: { type: "Numeric" },
            d: {
              type: "Numeric",
              isFormula: true,
              formula: "n * 2",
              inferredFormula: "=n*2 (display)",
              formulaFn: (row) => Number(row.n ?? 0) * 2,
            },
          },
          rows: [{ id: 1, n: 3 }],
        },
      },
    })
    const d = state.tables.get("T")!.columns.d
    expect(d.formula).toBe("n * 2")
    expect(d.inferredFormula).toBe("=n*2 (display)")
  })

  it("syncs RefList gristHelper labels after UpdateRecord when helper has only a Grist formula string", () => {
    const bus = createEventBus()
    const state = createDocument({
      generatedAt: "2026-01-01T00:00:00.000Z",
      docName: "D",
      tables: {
        Tags: {
          columns: {
            Nom: { type: "Text", parentPos: 1 },
          },
          rows: [
            { id: 1, Nom: "Alpha" },
            { id: 2, Nom: "Beta" },
          ],
        },
        People: {
          columns: {
            tags: {
              type: "RefList:Tags",
              parentPos: 2,
              displayColRef: 3,
            },
            gristHelper_tags: {
              colRef: 3,
              type: "Any",
              parentPos: 3,
              isFormula: true,
              formula: "$tags.Nom",
            },
          },
          rows: [{ id: 10, tags: ["L", 1], gristHelper_tags: ["stale"] }],
        },
      },
    })

    applyUserActions(state, bus, [["UpdateRecord", "People", 10, { tags: ["L", 1, 2] }]])
    const row = getTable(state, "People").rows[0]
    expect(row.tags).toEqual(["L", 1, 2])
    // Stored as Grist stores a list (#135).
    expect(row.gristHelper_tags).toEqual(["L", "Alpha", "Beta"])
  })
})
