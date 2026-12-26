/**
 * The `useGrist()` contract: what widgets rely on, member by member, through
 * public entry points only. The runtime under it can change; these can't,
 * except in a breaking release that says what replaces a member.
 *
 * Every member of the result has a `describe("<member>")` block here: the
 * first test fails when a member exists without one.
 */

import { readFileSync } from "node:fs"

import { describe, expect, it, vi } from "vitest"
import { screen, waitFor } from "@testing-library/react"

import { presets } from "../../src/emulator"
import { actionsOf, eventsOf } from "../../src/emulator/testing"
import { renderProbe, settle, untilReady } from "./harness"
import { gristCellText, gristDocumentSettings, parseGristInput, type GristRow, type UseGristOptions } from "../../src/sdk"

/** todoList with a REST access token, for the attachment and REST members. */
const withToken = () => ({
  emulator: {
    document: {
      ...presets.todoList(),
      accessToken: { token: "tok", baseUrl: "https://grist.example/api/docs/doc1", ttlMsecs: 60_000 },
    },
  },
})

const MEMBERS = [
  "status",
  "error",
  "reload",
  "theme",
  "record",
  "records",
  "mappedRecord",
  "mappedRecords",
  "cellIssues",
  "mappings",
  "columnMappingStatus",
  "mode",
  "resolveMappedColumnId",
  "mapBack",
  "updateRecord",
  "addRecord",
  "currentTableId",
  "recordChosen",
  "fetchRows",
  "listTables",
  "listColumns",
  "table",
  "getTable",
  "write",
  "readOnly",
  "updateAvailable",
  "actionStatus",
  "actionError",
  "applyActions",
  "widgetOptions",
  "optionsIssue",
  "setWidgetOptions",
  "patchWidgetOptions",
  "configurationOpen",
  "optionsDraft",
  "openConfiguration",
  "closeConfiguration",
  "setCursorPosition",
  "setLinkedRowSelection",
  "getAttachmentUrl",
  "fetchAttachmentBlob",
  "uploadAttachment",
  "fetchWithAuth",
] as const

const MAPPED = {
  requiredAccess: "read table",
  columns: [
    { name: "Label", type: "Text" },
    { name: "Flag", type: "Bool", optional: true },
  ],
} as const

/** The text of a row's `title` cell. */
const titleOf = (row: GristRow | null | undefined) => row && gristCellText(row.cells.title!)

describe("the contract covers every member", () => {
  it("each listed member exists on useGrist() and has a describe block", async () => {
    const { w } = renderProbe()
    await untilReady(w)
    const keys = Object.keys(w())
    for (const m of MEMBERS) expect(keys, `useGrist().${m}`).toContain(m)
    const source = readFileSync(new URL(import.meta.url), "utf8")
    for (const m of MEMBERS) expect(source, `describe("${m}")`).toContain(`describe("${m}"`)
    // Nothing on the result that the contract doesn't list.
    expect(keys.filter((k) => !(MEMBERS as readonly string[]).includes(k))).toEqual([])
  })
})

describe("status", () => {
  it("is booting, then ready inside Grist", async () => {
    const { w } = renderProbe()
    expect(["booting", "ready"]).toContain(w().status)
    await untilReady(w)
  })

  it("is error when Grist grants less access than the widget declares", async () => {
    const { w, emulator } = renderProbe({ requiredAccess: "full" })
    await untilReady(w)
    await settle(() => emulator.setInteraction({ access_level: "read table" }))
    await waitFor(() => expect(w().status).toBe("error"))
  })
})

describe("error", () => {
  it("is null when connected, a message when access is refused", async () => {
    const { w, emulator } = renderProbe({ requiredAccess: "full" })
    await untilReady(w)
    expect(w().error).toBeNull()
    await settle(() => emulator.setInteraction({ access_level: "none" }))
    await waitFor(() => expect(w().error).toMatch(/access/i))
  })
})

describe("reload", () => {
  it("reconnects and comes back ready with the same data", async () => {
    const { w } = renderProbe()
    await untilReady(w)
    await settle(() => w().reload())
    await untilReady(w)
    await waitFor(() => expect(w().records).toHaveLength(3))
  })
})

describe("theme", () => {
  it("follows Grist's theme", async () => {
    const { w, emulator } = renderProbe({ requiredAccess: "read table" }, { emulator: { document: presets.todoList(), initialTheme: "light" } })
    await untilReady(w)
    await waitFor(() => expect(w().theme).toBe("light"))
    await settle(() => emulator.theme.set("dark"))
    await waitFor(() => expect(w().theme).toBe("dark"))
  })
})

describe("record", () => {
  it("is the selected row, and follows the cursor", async () => {
    const { w, emulator } = renderProbe()
    await untilReady(w)
    await waitFor(() => expect(titleOf(w().record)).toBe("Buy milk"))
    await settle(() => emulator.selectRow(3))
    await waitFor(() => expect(titleOf(w().record)).toBe("Ship it"))
  })
})

describe("records", () => {
  it("is every row of the section, and follows data changes", async () => {
    const { w, emulator } = renderProbe()
    await untilReady(w)
    await waitFor(() => expect(w().records?.map((r) => r.id)).toEqual([1, 2, 3]))
    await settle(() => emulator.mutate.addRow("Tasks", { title: "Fourth", done: false, priority: "low" }))
    await waitFor(() => expect(w().records).toHaveLength(4))
  })
})

describe("mappings", () => {
  it("is the logical → real column map Grist reports", async () => {
    const { w, emulator } = renderProbe(MAPPED)
    await untilReady(w)
    await settle(() => emulator.setColumnMappings({ Label: "title", Flag: "done" }))
    await waitFor(() => expect(w().mappings).toMatchObject({ Label: "title", Flag: "done" }))
  })
})

describe("columnMappingStatus", () => {
  it("lists the required columns not mapped yet, then is ok", async () => {
    const { w, emulator } = renderProbe(MAPPED)
    await untilReady(w)
    await settle(() => emulator.setColumnMappings({}))
    await waitFor(() => expect(w().columnMappingStatus).toMatchObject({ ok: false, missing: ["Label"] }))
    await settle(() => emulator.setColumnMappings({ Label: "title" }))
    await waitFor(() => expect(w().columnMappingStatus.ok).toBe(true))
  })
})

describe("mappedRecord", () => {
  it("is the selected row under the logical names, null until mapped", async () => {
    const { w, emulator } = renderProbe(MAPPED)
    await untilReady(w)
    await settle(() => emulator.setColumnMappings({}))
    await waitFor(() => expect(w().mappedRecord).toBeNull())
    await settle(() => emulator.setColumnMappings({ Label: "title", Flag: "done" }))
    await waitFor(() => expect(w().mappedRecord).toMatchObject({ Label: "Buy milk", Flag: false }))
  })
})

describe("mappedRecords", () => {
  it("is every row under the declared names, its cells beside them, with read-table access", async () => {
    const { w, emulator } = renderProbe(MAPPED)
    await untilReady(w)
    await settle(() => emulator.setColumnMappings({ Label: "title", Flag: "done" }))
    await waitFor(() =>
      expect(w().mappedRecords).toMatchObject([
        { id: 1, Label: "Buy milk", Flag: false },
        { id: 2, Label: "Write the SOTA emulator", Flag: true, cells: { Label: { kind: "text" }, Flag: { kind: "bool", value: true } } },
        { id: 3, Label: "Ship it", Flag: false },
      ])
    )
  })
})

describe("cellIssues", () => {
  it("names the mapped cells that hold no value of their declared type, and nulls them", async () => {
    const { w, emulator } = renderProbe({
      requiredAccess: "read table",
      columns: [{ name: "Label", type: "Text" }, { name: "Count", type: "Numeric" }],
    })
    await untilReady(w)
    // An Any column (a formula's, say) holding text: Grist maps it to any declaration, whatever its values.
    await settle(() =>
      emulator.apply([
        ["AddColumn", "Tasks", "count", { type: "Any" }],
        ["BulkUpdateRecord", "Tasks", [1, 2, 3], { count: ["Buy milk", 2, 3] }],
      ])
    )
    await settle(() => emulator.setColumnMappings({ Label: "title", Count: "count" }))
    await waitFor(() => expect(w().cellIssues).toHaveLength(1))
    expect(w().cellIssues[0]).toEqual({ rowId: 1, column: "Count", message: '"Buy milk" doesn\'t fit a Numeric column', value: { kind: "misfit", text: "Buy milk" } })
    expect(w().mappedRecord).toMatchObject({ Label: "Buy milk", Count: null })
    await settle(() => emulator.setColumnMappings({ Label: "title", Count: undefined as never }))
  })
})

describe("resolveMappedColumnId", () => {
  it("gives the real column id of a logical name", async () => {
    const { w, emulator } = renderProbe(MAPPED)
    await untilReady(w)
    await settle(() => emulator.setColumnMappings({ Label: "title" }))
    await waitFor(() => expect(w().resolveMappedColumnId("Label")).toBe("title"))
  })
})

describe("mapBack", () => {
  it("turns a logical-name patch into real column ids", async () => {
    const { w, emulator } = renderProbe(MAPPED)
    await untilReady(w)
    await settle(() => emulator.setColumnMappings({ Label: "title", Flag: "done" }))
    await waitFor(() => expect(w().mapBack({ Label: "x", Flag: true })).toEqual({ title: "x", done: true }))
  })
})

/** todoList with a ChoiceList, a RefList and a Date column, values stored as Grist stores them. */
const withTypedColumns = () => {
  const doc = presets.todoList()
  const tasks = doc.tables.Tasks!
  return {
    emulator: {
      document: {
        ...doc,
        tables: {
          Tasks: {
            ...tasks,
            columns: {
              ...tasks.columns,
              tags: { type: "ChoiceList", label: "Tags", widgetOptions: { choices: ["home", "work"] } },
              links: { type: "RefList:Tasks", label: "Links" },
              due: { type: "Date", label: "Due" },
            },
            rows: (tasks.rows ?? []).map((row) => ({ ...row, tags: ["L", "home"], links: ["L", 2], due: 1_794_441_600 })),
          },
        },
      },
    },
  }
}

const TYPED: UseGristOptions = {
  requiredAccess: "full",
  columns: [
    { name: "Tags", type: "ChoiceList" },
    { name: "Links", type: "RefList" },
    { name: "Due", type: "Date" },
  ],
}

describe("a record written back", () => {
  it("writes back what mappedRecord gives, stored as Grist stores it", async () => {
    const { w, emulator } = renderProbe(TYPED, withTypedColumns())
    await untilReady(w)
    await settle(() => emulator.setColumnMappings({ Tags: "tags", Links: "links", Due: "due" }))
    await waitFor(() => expect(w().mappedRecord).toMatchObject({ Tags: ["home"], Links: [2] }))
    const read = w().mappedRecord as { Tags: string[]; Links: number[]; Due: string }
    expect(read.Due).toBe("2026-11-12")

    const fields = w().mapBack({ Tags: [...read.Tags, "work"], Links: [...read.Links, 3], Due: "2026-12-01" })
    expect(fields).toEqual({ tags: ["home", "work"], links: [2, 3], due: "2026-12-01" })
    await settle(() => w().table.update({ id: 1, fields }))

    const stored = emulator.state.tables.get("Tasks")!.rows.find((r) => r.id === 1)!
    expect(stored).toMatchObject({ tags: ["L", "home", "work"], links: ["L", 2, 3], due: 1_796_083_200 })
    await waitFor(() => expect(w().mappedRecord).toMatchObject({ Tags: ["home", "work"], Links: [2, 3] }))
    expect(w().cellIssues).toEqual([])
  })
})

describe("updateRecord", () => {
  it("writes a patch under declared names to the selected row, stored as Grist stores it", async () => {
    const { w, emulator } = renderProbe(TYPED, withTypedColumns())
    await untilReady(w)
    await settle(() => emulator.setColumnMappings({ Tags: "tags", Links: "links", Due: "due" }))
    await waitFor(() => expect(w().mappedRecord).toMatchObject({ Tags: ["home"] }))
    await settle(() => w().updateRecord({ Tags: ["home", "work"], Due: "2026-12-01" }))
    const stored = emulator.state.tables.get("Tasks")!.rows.find((r) => r.id === 1)!
    expect(stored).toMatchObject({ tags: ["L", "home", "work"], due: 1_796_083_200 })
  })

  it("takes a row id, and rejects with no row selected and none given", async () => {
    const { w, emulator } = renderProbe(TYPED, withTypedColumns())
    await untilReady(w)
    await settle(() => emulator.setColumnMappings({ Tags: "tags", Links: "links", Due: "due" }))
    await settle(() => w().updateRecord(3, { Links: [1] }))
    expect(emulator.state.tables.get("Tasks")!.rows.find((r) => r.id === 3)!.links).toEqual(["L", 1])
    await settle(() => emulator.selectRow(null))
    await expect(w().updateRecord({ Links: [1] })).rejects.toThrow(/no row is selected/)
  })

  it("writes a column called cells, in a widget that declares none", async () => {
    const { w, emulator } = renderProbe({ requiredAccess: "full" })
    await untilReady(w)
    await settle(() => emulator.apply([["AddColumn", "Tasks", "cells", { type: "Text" }]]))
    await settle(() => w().updateRecord(1, { cells: "B4" }))
    expect(emulator.state.tables.get("Tasks")!.rows[0]).toMatchObject({ cells: "B4" })
  })
})

describe("addRecord", () => {
  it("adds a row from a patch under declared names and resolves to its id", async () => {
    const { w, emulator } = renderProbe(TYPED, withTypedColumns())
    await untilReady(w)
    await settle(() => emulator.setColumnMappings({ Tags: "tags", Links: "links", Due: "due" }))
    let id = 0
    await settle(async () => {
      id = await w().addRecord({ Tags: ["work"] })
    })
    expect(id).toBe(4)
    expect(emulator.state.tables.get("Tasks")!.rows.find((r) => r.id === 4)!.tags).toEqual(["L", "work"])
  })
})

describe("mode", () => {
  it("is row on a row, new-row on the add-row placeholder, empty with no selection", async () => {
    const { w, emulator } = renderProbe()
    await untilReady(w)
    await waitFor(() => expect(w().mode).toBe("row"))
    await settle(() => emulator.selectRow("new"))
    await waitFor(() => expect(w().mode).toBe("new-row"))
    // Not the row before, which a widget would show, and write to, as if it were chosen.
    expect([w().record, w().mappedRecord]).toEqual([null, null])
    await settle(() => expect(w().updateRecord({ title: "x" })).rejects.toThrow("no row is selected"))
    await settle(() => emulator.selectRow(null))
    await waitFor(() => expect(w().mode).toBe("empty"))
  })
})

describe("currentTableId", () => {
  it("is the section's table", async () => {
    const { w } = renderProbe()
    await untilReady(w)
    await waitFor(() => expect(w().currentTableId).toBe("Tasks"))
  })
})

describe("recordChosen", () => {
  it.each([["Cursor:Same-Table", true], ["Cursor:Reference", true], ["Filter:Row->Col", false], [null, false], [undefined, null]])("reads a link %j as %s", async (asTarget, chosen) => {
    const linking = asTarget === undefined ? undefined : { asTarget, asSource: null }
    const { w } = renderProbe({}, { emulator: { widgetInteraction: { access_level: "read table", linking } } })
    await untilReady(w)
    await waitFor(() => expect(w().recordChosen).toBe(chosen))
  })

  it("is false on the empty line", async () => {
    const linking = { asTarget: "Cursor:Reference", asSource: null }
    const { w, emulator } = renderProbe({}, { emulator: { widgetInteraction: { access_level: "read table", linking } } })
    await untilReady(w)
    await waitFor(() => expect(w().recordChosen).toBe(true))
    await settle(() => emulator.selectRow("new"))
    await waitFor(() => expect([w().mode, w().recordChosen]).toEqual(["new-row", false]))
  })
})

describe("fetchRows", () => {
  it("reads the section's rows, in its order, without a table id", async () => {
    const { w } = renderProbe()
    await untilReady(w)
    const rows = await w().fetchRows()
    expect(rows.map((r) => [r.id, titleOf(r)])).toEqual([
      [1, "Buy milk"],
      [2, "Write the SOTA emulator"],
      [3, "Ship it"],
    ])
  })

  it("reads any table as rows with full access", async () => {
    const { w } = renderProbe({ requiredAccess: "full" })
    await untilReady(w)
    const rows = await w().fetchRows("Tasks")
    expect(rows.map(titleOf)).toEqual(["Buy milk", "Write the SOTA emulator", "Ship it"])
    // An option not chosen yet is no table: never the widget's own rows in its place.
    await expect(w().fetchRows("")).rejects.toThrow()
  })

  it("gives Grist's columns with { columnar: true }", async () => {
    const { w } = renderProbe({ requiredAccess: "full" })
    await untilReady(w)
    expect(await w().fetchRows("Tasks", { columnar: true })).toMatchObject({ id: [1, 2, 3], title: ["Buy milk", "Write the SOTA emulator", "Ship it"] })
  })

  it("refuses the columns the section doesn't show without full access, as Grist does", async () => {
    const { w } = renderProbe()
    await untilReady(w)
    await expect(w().fetchRows(null, { includeColumns: "normal" })).rejects.toThrow("Setting includeColumns to normal requires full access. Current access level is read table")
  })
})

describe("listTables", () => {
  it("lists the document's user tables", async () => {
    const { w } = renderProbe({ requiredAccess: "full" })
    await untilReady(w)
    expect(await w().listTables()).toEqual(["Tasks"])
  })
})

describe("listColumns", () => {
  it("lists a table's columns with their types, in the table's order", async () => {
    const doc = presets.todoList()
    // `due` was inserted before `done`: Grist gives it last.
    doc.tables.Tasks!.columns = {
      title: { type: "Text", colRef: 2, parentPos: 2 },
      done: { type: "Bool", colRef: 3, parentPos: 3 },
      due: { type: "Date", colRef: 4, parentPos: 2.5 },
    }
    const { w } = renderProbe({ requiredAccess: "full" }, { emulator: { document: doc } })
    await untilReady(w)
    const cols = await w().listColumns("Tasks")
    expect(cols.map((c) => [c.colId, c.type])).toEqual([
      ["title", "Text"],
      ["due", "Date"],
      ["done", "Bool"],
      ["priority", "Text"],
    ])
  })

  it("lists a column people fill in though its default is NOW() or the user", async () => {
    const doc = presets.todoList()
    Object.assign(doc.tables.Tasks!.columns!, { due: { type: "Date", formula: "NOW()" }, owner: { type: "Text", formula: "user.Name" } })
    const { w } = renderProbe({ requiredAccess: "full" }, { emulator: { document: doc } })
    await untilReady(w)
    const types = new Map((await w().listColumns("Tasks")).map((c) => [c.colId, c.type]))
    expect([types.get("due"), types.get("owner")]).toEqual(["Date", "Text"])
  })

  it("gives each column's settings, and the column a reference shows", async () => {
    const doc = presets.todoList()
    const tasks = doc.tables.Tasks!
    tasks.columns!.priority = { ...tasks.columns!.priority, colRef: 13, widgetOptions: { choices: ["high", "medium", "low"] } }
    doc.tables.People = {
      columns: { name: { type: "Date", colRef: 21, widgetOptions: { dateFormat: "YYYY" } } },
      rows: [{ id: 1, name: 0 }],
    }
    tasks.columns!.owner = { type: "Ref:People", colRef: 14, visibleColRef: 21 }
    // The access rules hide the column it shows.
    tasks.columns!.boss = { type: "Ref:People", colRef: 15, visibleColRef: 22 }
    const { w } = renderProbe({ requiredAccess: "full" }, { emulator: { document: doc } })
    await untilReady(w)
    const cols = await w().listColumns("Tasks")
    expect(cols.find((c) => c.colId === "priority")?.widgetOptions).toEqual({ choices: ["high", "medium", "low"] })
    expect(cols.find((c) => c.colId === "owner")).toMatchObject({ type: "Ref:People", visibleCol: "name", shows: { type: "Date", widgetOptions: { dateFormat: "YYYY" } } })
    expect(cols.find((c) => c.colId === "boss")?.shows).toEqual({})
    expect(cols.find((c) => c.colId === "title")?.shows).toBeUndefined()
  })

  it("also reads the document's locale, currency and time zone, which a widget saved in the document has no address to learn", async () => {
    const amount = { type: "Numeric" }
    const doc = presets.todoList()
    doc.tables._grist_DocInfo = {
      columns: { timezone: { type: "Text" }, documentSettings: { type: "Text" } },
      rows: [{ id: 1, timezone: "Asia/Bangkok", documentSettings: JSON.stringify({ locale: "fr-FR", currency: "USD" }) }],
    }
    const { w } = renderProbe({ requiredAccess: "full" }, { emulator: { document: doc } })
    await untilReady(w)
    expect(parseGristInput(amount, "1 234,5")).toEqual({ ok: false, issue: "notNumber" })
    expect(gristDocumentSettings()).toBeNull()
    await w().listColumns("Tasks")
    expect(gristDocumentSettings()).toEqual({ locale: "fr-FR", currency: "USD", timezone: "Asia/Bangkok" })
    expect(["1 234,5", "1,234", "5 $"].map((text) => parseGristInput(amount, text))).toEqual([1234.5, 1.234, 5].map((value) => ({ ok: true, value })))
    expect(gristCellText({ kind: "number", value: 1234.5 }, { type: "Numeric", widgetOptions: { numMode: "currency" } })).toMatch(/^1\s234,50\s\$$/)
  })
})

describe("table", () => {
  it("creates, updates and destroys rows in the section's table", async () => {
    const { w, emulator } = renderProbe({ requiredAccess: "full" })
    await untilReady(w)
    await waitFor(() => expect(w().currentTableId).toBe("Tasks"))
    await settle(() => w().table.create({ fields: { title: "New", done: false, priority: "low" } }))
    await settle(() => w().table.update({ id: 1, fields: { title: "Renamed" } }))
    await settle(() => w().table.destroy(2))
    const kinds = actionsOf(emulator).map((a) => a[0])
    expect(kinds).toEqual(expect.arrayContaining(["AddRecord", "UpdateRecord", "RemoveRecord"]))
    await waitFor(() => expect(w().records?.map(titleOf)).toEqual(["Renamed", "Ship it", "New"]))
  })
})

describe("getTable", () => {
  it("writes to a table by id", async () => {
    const { w, emulator } = renderProbe({ requiredAccess: "full" })
    await untilReady(w)
    await settle(() => w().getTable("Tasks").create({ fields: { title: "Elsewhere" } }))
    expect(emulator.state.tables.get("Tasks")!.rows.some((r) => r.title === "Elsewhere")).toBe(true)
  })
})

describe("write", () => {
  it("makes several changes as one, and resolves to the ids of the rows added", async () => {
    const { w, emulator } = renderProbe({ requiredAccess: "full" })
    await untilReady(w)
    let ids: number[] = []
    await settle(async () => {
      ids = await w().write(({ add, update, remove }) => {
        add("Tasks", { title: "New" })
        update("Tasks", 1, { title: "Renamed" })
        remove("Tasks", 2)
      })
    })
    const rows = emulator.state.tables.get("Tasks")!.rows
    expect(rows.find(({ id }) => id === ids[0])).toMatchObject({ title: "New" })
    expect(rows.find(({ id }) => id === 1)).toMatchObject({ title: "Renamed" })
    expect(rows.some(({ id }) => id === 2)).toBe(false)
  })
})

describe("readOnly", () => {
  it("is false on a document open for editing", async () => {
    const { w } = renderProbe({ requiredAccess: "full" })
    await untilReady(w)
    expect(w().readOnly).toBe(false)
  })

  it("is true on a document open read-only: writes fail without reaching Grist, options are kept", async () => {
    const { w, emulator } = renderProbe({ requiredAccess: "full" }, { readOnly: true })
    await untilReady(w)
    expect(w().readOnly).toBe(true)
    await expect(w().table.update({ id: 1, fields: { title: "Changed" } })).rejects.toThrow(/No write access/)
    await expect(w().applyActions([["UpdateRecord", "Tasks", 1, { title: "Changed" }]])).rejects.toThrow(/read-only/)
    expect(emulator.state.tables.get("Tasks")!.rows[0]!.title).toBe("Buy milk")
    expect(w().actionStatus).toBe("idle")
    // Grist keeps a widget's options in view mode too.
    await settle(() => w().setWidgetOptions({ zoom: 2 }))
    expect(emulator.state.widgetOptions).toMatchObject({ zoom: 2 })
  })

  it("comes from Grist's readonly=true in the widget's URL, and Grist refuses writes the same way", async () => {
    const { w, emulator } = renderProbe({ requiredAccess: "full" }, { readOnly: true })
    await untilReady(w)
    expect(new URLSearchParams(location.search).get("readonly")).toBe("true")
    await expect(emulator.grist!.docApi.applyUserActions([["UpdateRecord", "Tasks", 1, { title: "x" }]])).rejects.toThrow("No write access")
  })

  it("is learnt from the first write Grist refuses where no address says it, in a widget saved in the document", async () => {
    const { w, emulator } = renderProbe({ requiredAccess: "full" })
    await untilReady(w)
    emulator.state.readOnly = true
    await settle(() => w().table.update({ id: 1, fields: { title: "Changed" } }).catch((err: Error) => expect(err.message).toBe("No write access")))
    expect([w().readOnly, w().actionStatus, w().actionError]).toEqual([true, "idle", null])
  })
})

describe("actionStatus", () => {
  it("is idle, and idle again after a write", async () => {
    const { w } = renderProbe({ requiredAccess: "full" })
    await untilReady(w)
    await waitFor(() => expect(w().currentTableId).toBe("Tasks"))
    expect(w().actionStatus).toBe("idle")
    await settle(() => w().table.create({ fields: { title: "x" } }))
    await waitFor(() => expect(w().actionStatus).toBe("idle"))
  })
})

describe("actionError", () => {
  it("holds the message of a write that failed", async () => {
    const { w } = renderProbe({ requiredAccess: "full" })
    await untilReady(w)
    await settle(async () => {
      await w()
        .getTable("NoSuchTable")
        .create({ fields: { a: 1 } })
        .catch(() => {})
    })
    await waitFor(() => expect(w().actionError).toBeTruthy())
  })
})

describe("applyActions", () => {
  it("applies user actions in one call", async () => {
    const { w, emulator } = renderProbe({ requiredAccess: "full" })
    await untilReady(w)
    await settle(() => w().applyActions([["AddRecord", "Tasks", null, { title: "Batch" }]]))
    expect(actionsOf(emulator).some((a) => a[0] === "AddRecord")).toBe(true)
  })
})

describe("widgetOptions", () => {
  it("is the options Grist holds for the widget, and follows changes", async () => {
    const { w, emulator } = renderProbe({ requiredAccess: "read table" }, {
      emulator: { document: presets.todoList(), widgetOptions: { color: "red" } },
    })
    await untilReady(w)
    await waitFor(() => expect(w().widgetOptions).toMatchObject({ color: "red" }))
    await settle(() => emulator.setOptions({ color: "blue" }))
    await waitFor(() => expect(w().widgetOptions).toMatchObject({ color: "blue" }))
  })

  it("with optionsVersion: migrates older options on read, hides the version, writes nothing", async () => {
    const migrate = (o: Record<string, unknown>, from: number) => (from < 2 ? { colour: o.color } : o)
    const { w, emulator } = renderProbe({ requiredAccess: "full", optionsVersion: 2, migrate }, {
      emulator: { document: presets.todoList(), widgetOptions: { color: "red" } },
    })
    await untilReady(w)
    await waitFor(() => expect(w().widgetOptions).toEqual({ colour: "red" }))
    expect(emulator.state.widgetOptions).toEqual({ color: "red" })
  })
})

describe("optionsIssue", () => {
  it("is null for options the widget may write, and says why it may not otherwise; an empty write resets them", async () => {
    const { w, emulator } = renderProbe({ requiredAccess: "full", optionsVersion: 2, migrate: (o) => o }, {
      emulator: { document: presets.todoList(), widgetOptions: { a: 1, __version: 2 } },
    })
    await untilReady(w)
    await waitFor(() => expect(w().widgetOptions).toEqual({ a: 1 }))
    expect(w().optionsIssue).toBeNull()
    await settle(() => emulator.setOptions({ b: 2, __version: 5 }))
    await waitFor(() => expect(w().optionsIssue).toMatch(/newer version/))
    await settle(() => w().setWidgetOptions({}))
    await waitFor(() => expect(w().optionsIssue).toBeNull())
    expect(emulator.state.widgetOptions).toEqual({ __version: 2 })
  })
})

describe("setWidgetOptions", () => {
  it("replaces the widget's options", async () => {
    const { w, emulator } = renderProbe({ requiredAccess: "full" }, {
      emulator: { document: presets.todoList(), widgetOptions: { a: 1 } },
    })
    await untilReady(w)
    await settle(() => w().setWidgetOptions({ b: 2 }))
    expect(emulator.state.widgetOptions).toEqual({ b: 2 })
  })

  it("with optionsVersion: writes them under it, never over a newer version's", async () => {
    const { w, emulator } = renderProbe({ requiredAccess: "full", optionsVersion: 3, migrate: (o) => o }, {
      emulator: { document: presets.todoList(), widgetOptions: { a: 1, __version: 3 } },
    })
    await untilReady(w)
    await settle(() => w().setWidgetOptions({ b: 2 }))
    expect(emulator.state.widgetOptions).toEqual({ b: 2, __version: 3 })
    await settle(() => emulator.setOptions({ c: 3, __version: 4 }))
    await expect(w().setWidgetOptions({ d: 4 })).rejects.toThrow(/newer version/)
    expect(emulator.state.widgetOptions).toEqual({ c: 3, __version: 4 })
  })
})

describe("patchWidgetOptions", () => {
  it("merges into the widget's options", async () => {
    const { w, emulator } = renderProbe({ requiredAccess: "full" }, {
      emulator: { document: presets.todoList(), widgetOptions: { a: 1 } },
    })
    await untilReady(w)
    await waitFor(() => expect(w().widgetOptions).toMatchObject({ a: 1 }))
    await settle(() => w().patchWidgetOptions({ b: 2 }))
    expect(emulator.state.widgetOptions).toEqual({ a: 1, b: 2 })
  })

  it("keeps every patch of several made together", async () => {
    const { w, emulator } = renderProbe({ requiredAccess: "full" }, {
      emulator: { document: presets.todoList(), widgetOptions: { a: 1 } },
    })
    await untilReady(w)
    await settle(() => Promise.all([w().patchWidgetOptions({ b: 2 }), w().patchWidgetOptions({ c: 3 })]))
    expect(emulator.state.widgetOptions).toEqual({ a: 1, b: 2, c: 3 })
  })

  it("writes what it was given, whatever becomes of the object meanwhile", async () => {
    const { w, emulator } = renderProbe({ requiredAccess: "full" }, { emulator: { document: presets.todoList() } })
    await untilReady(w)
    const patch = { order: ["a"] }
    await settle(() => {
      const written = [w().setWidgetOptions(patch)]
      patch.order.push("b")
      written.push(w().patchWidgetOptions({ first: patch }))
      patch.order.push("c")
      return Promise.all(written)
    })
    expect(emulator.state.widgetOptions).toEqual({ order: ["a"], first: { order: ["a", "b"] } })
  })

  it("is read by the widget once it is written, before Grist sends the options back", async () => {
    const { w, emulator } = renderProbe({ requiredAccess: "full", optionsVersion: 2, migrate: (o) => o }, {
      emulator: { document: presets.todoList(), widgetOptions: { a: 1, __version: 2 } },
    })
    await untilReady(w)
    await waitFor(() => expect(w().widgetOptions).toEqual({ a: 1 }))
    vi.spyOn(emulator.grist!, "setOptions").mockResolvedValue(undefined)
    await settle(() => w().patchWidgetOptions({ b: 2 }))
    expect(w().widgetOptions).toEqual({ a: 1, b: 2 })
  })
})

describe("configurationOpen", () => {
  it("is false until something opens the configuration view", async () => {
    const { w } = renderProbe({ requiredAccess: "full", hasCustomOptions: true })
    await untilReady(w)
    expect(w().configurationOpen).toBe(false)
  })

  it("turns true when Grist's \"Open configuration\" is clicked, then calls the widget's own onEditOptions", async () => {
    const onEditOptions = vi.fn()
    const { w, emulator } = renderProbe({ requiredAccess: "full", hasCustomOptions: true, onEditOptions })
    await untilReady(w)
    await settle(() => emulator.openConfiguration())
    expect(w().configurationOpen).toBe(true)
    expect(onEditOptions).toHaveBeenCalledTimes(1)
  })

  it("has no Grist button to open it without hasCustomOptions, as in Grist", async () => {
    const { w, emulator } = renderProbe({ requiredAccess: "full" })
    await untilReady(w)
    await expect(emulator.openConfiguration()).rejects.toThrow(/hasCustomOptions/)
    expect(w().configurationOpen).toBe(false)
  })
})

describe("updateAvailable", () => {
  // A widget saved in the document: tests/app/at-opening.test.tsx.
  it("is false for a widget at its address", async () => {
    const { w } = renderProbe()
    await untilReady(w)
    expect(w().updateAvailable).toBe(false)
  })
})

describe("optionsDraft", () => {
  it("is true once the widget's own write comes back, as Grist sends a draft of the section", async () => {
    const { w } = renderProbe({ requiredAccess: "full", hasCustomOptions: true }, {
      emulator: { document: presets.todoList(), widgetOptions: { a: 1 } },
    })
    await untilReady(w)
    expect(w().optionsDraft).toBe(false)
    await settle(() => w().patchWidgetOptions({ b: 2 }))
    expect(w().optionsDraft).toBe(true)
    await settle(() => w().setWidgetOptions({ c: 3 }))
    expect(w().optionsDraft).toBe(true)
  })

  it("turns false when other options come (Grist's Revert sends the saved ones back)", async () => {
    const { w, emulator } = renderProbe({ requiredAccess: "full", hasCustomOptions: true }, {
      emulator: { document: presets.todoList(), widgetOptions: { a: 1 } },
    })
    await untilReady(w)
    await settle(() => w().patchWidgetOptions({ a: 2 }))
    expect(w().optionsDraft).toBe(true)
    await settle(() => emulator.setOptions({ a: 1 }))
    expect(w().optionsDraft).toBe(false)
  })

  it("starts afresh when the configuration opens: a write from elsewhere may be saved since", async () => {
    const { w } = renderProbe({ requiredAccess: "full", hasCustomOptions: true })
    await untilReady(w)
    await settle(() => w().patchWidgetOptions({ a: 2 }))
    expect(w().optionsDraft).toBe(true)
    await settle(() => w().openConfiguration())
    expect(w().optionsDraft).toBe(false)
  })

  it("turns false when the configuration closes: Grist tells a widget nothing on Save", async () => {
    const { w } = renderProbe({ requiredAccess: "full", hasCustomOptions: true })
    await untilReady(w)
    await settle(() => w().openConfiguration())
    await settle(() => w().patchWidgetOptions({ a: 2 }))
    expect(w().optionsDraft).toBe(true)
    await settle(() => w().closeConfiguration())
    expect(w().optionsDraft).toBe(false)
  })
})

describe("openConfiguration", () => {
  it("opens the configuration view from the widget, as Grist's button does", async () => {
    const { w } = renderProbe({ requiredAccess: "full", hasCustomOptions: true })
    await untilReady(w)
    await settle(() => w().openConfiguration())
    expect(w().configurationOpen).toBe(true)
  })
})

describe("closeConfiguration", () => {
  it("closes it, whoever opened it", async () => {
    const { w, emulator } = renderProbe({ requiredAccess: "full", hasCustomOptions: true })
    await untilReady(w)
    await settle(() => emulator.openConfiguration())
    await settle(() => w().closeConfiguration())
    expect(w().configurationOpen).toBe(false)
    await settle(() => w().openConfiguration())
    await settle(() => w().closeConfiguration())
    expect(w().configurationOpen).toBe(false)
  })
})

describe("setCursorPosition", () => {
  it("moves Grist's cursor", async () => {
    const { w, emulator } = renderProbe()
    await untilReady(w)
    await settle(() => w().setCursorPosition({ rowId: 3 }))
    expect(emulator.state.selection.rowId).toBe(3)
  })
})

describe("setLinkedRowSelection", () => {
  it("tells Grist which rows the widget selects", async () => {
    const { w, emulator } = renderProbe({ requiredAccess: "read table", allowSelectBy: true })
    await untilReady(w)
    await settle(() => w().setLinkedRowSelection([1, 3]))
    expect(eventsOf(emulator).some((e) => e.type === "cursor-change")).toBe(true)
  })
})

describe("getAttachmentUrl", () => {
  it("builds a download URL with an access token", async () => {
    const { w } = renderProbe({ requiredAccess: "full" }, withToken())
    await untilReady(w)
    const url = await w().getAttachmentUrl("7")
    expect(url).toMatch(/attachments\/7\/download\?auth=/)
  })
})

describe("fetchWithAuth", () => {
  it("calls the document's REST API with the access token, same origin only", async () => {
    const { w } = renderProbe({ requiredAccess: "full" }, withToken())
    await untilReady(w)
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}"))
    try {
      await w().fetchWithAuth("/tables/Tasks/records")
      const called = String(fetchMock.mock.calls[0]![0])
      expect(called).toBe("https://grist.example/api/docs/doc1/tables/Tasks/records?auth=tok")
      await expect(w().fetchWithAuth("https://evil.example/x")).rejects.toThrow(/refusing/)
    } finally {
      fetchMock.mockRestore()
    }
  })
})

describe("fetchAttachmentBlob", () => {
  it("downloads an attachment", async () => {
    const { w } = renderProbe({ requiredAccess: "full" }, withToken())
    await untilReady(w)
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("hi"))
    try {
      const got = await w().fetchAttachmentBlob("7")
      expect(got.blob.size).toBe(2)
      expect(String(fetchMock.mock.calls[0]![0])).toMatch(/\/attachments\/7\/download\?auth=tok/)
    } finally {
      fetchMock.mockRestore()
    }
  })
})

describe("uploadAttachment", () => {
  it("posts the file and returns the new attachment ids", async () => {
    const { w } = renderProbe({ requiredAccess: "full" }, withToken())
    await untilReady(w)
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("[12]"))
    try {
      const got = await w().uploadAttachment(new Blob(["x"]), { fileName: "a.txt" })
      expect(got.ids).toEqual([12])
      expect(String(fetchMock.mock.calls[0]![0])).toMatch(/\/attachments\?auth=/)
    } finally {
      fetchMock.mockRestore()
    }
  })

  // Grist refuses an upload with the same words to a viewer, and to a visitor trying a copy who hasn't written yet.
  const refusal = () => new Response('{"error":"No write access"}', { status: 403 })

  it("refused to a viewer, says the document is read-only, as a refused write does", async () => {
    const { w, emulator } = renderProbe({ requiredAccess: "full" }, withToken())
    await untilReady(w)
    emulator.state.readOnly = true
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () => refusal())
    try {
      await settle(() => expect(w().uploadAttachment(new Blob(["x"]))).rejects.toThrow(/^No write access$/))
      expect([w().readOnly, w().actionError, fetchMock.mock.calls.length]).toEqual([true, null, 1])
    } finally {
      fetchMock.mockRestore()
    }
  })

  it("refused to a visitor trying a copy, goes to the copy, with its own token", async () => {
    const { w, emulator } = renderProbe({ requiredAccess: "full" }, withToken())
    await untilReady(w)
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
      if (String(url).endsWith("auth=copy")) return new Response("[12]")
      emulator.state.accessToken = { ...emulator.state.accessToken!, token: "copy" }
      return refusal()
    })
    try {
      await settle(async () => expect((await w().uploadAttachment(new Blob(["x"]))).ids).toEqual([12]))
      expect([w().readOnly, w().actionStatus, fetchMock.mock.calls.length]).toEqual([false, "idle", 2])
    } finally {
      fetchMock.mockRestore()
    }
  })
})

describe("GristBoundary", () => {
  it("renders the widget once connected", async () => {
    const { w } = renderProbe({ requiredAccess: "read table" }, {}, { boundary: true })
    await waitFor(() => expect(screen.getByTestId("probe")).toHaveTextContent("ready"))
    expect(w().status).toBe("ready")
  })

  it("asks for more access instead of the widget when Grist refuses it", async () => {
    const { emulator } = renderProbe({ requiredAccess: "full" }, {}, { boundary: true })
    await waitFor(() => expect(screen.getByTestId("probe")).toBeInTheDocument())
    await settle(() => emulator.setInteraction({ access_level: "read table" }))
    await waitFor(() => expect(screen.queryByTestId("probe")).not.toBeInTheDocument())
    expect(screen.getByText(/More access needed/i)).toBeInTheDocument()
  })

  it("asks to map the columns while a required one is missing", async () => {
    const { emulator } = renderProbe(MAPPED, {}, { boundary: true })
    await settle(() => emulator.setColumnMappings({}))
    await waitFor(() => expect(screen.getByText(/Map your columns/i)).toBeInTheDocument())
    await settle(() => emulator.setColumnMappings({ Label: "title" }))
    await waitFor(() => expect(screen.getByTestId("probe")).toBeInTheDocument())
  })
})
