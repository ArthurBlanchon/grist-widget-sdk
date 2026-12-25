import { describe, expect, it, vi } from "vitest"

import { createGristEmulator, presets } from "../../src/emulator"

describe("inline transport", () => {
  it("synthesises grist global with all expected methods", () => {
    const emu = createGristEmulator({ document: presets.todoList() })
    expect(emu.grist).toBeDefined()
    const g = emu.grist!
    expect(typeof g.ready).toBe("function")
    expect(typeof g.onRecord).toBe("function")
    expect(typeof g.onRecords).toBe("function")
    expect(typeof g.onOptions).toBe("function")
    expect(typeof g.fetchSelectedTable).toBe("function")
    expect(typeof g.fetchSelectedRecord).toBe("function")
    expect(g.docApi).toBeDefined()
    expect(g.selectedTable).toBeDefined()
    emu.dispose()
  })

  it("ready() triggers initial onRecords / onRecord / onOptions", async () => {
    const emu = createGristEmulator({ document: presets.todoList() })
    const g = emu.grist!
    const onRecord = vi.fn()
    const onRecords = vi.fn()
    const onOptions = vi.fn()
    g.onRecord(onRecord)
    g.onRecords(onRecords)
    g.onOptions(onOptions)

    await g.ready({ requiredAccess: "read table" })
    await flush()

    expect(onOptions).toHaveBeenCalled()
    expect(onRecords).toHaveBeenCalled()
    expect(onRecord).toHaveBeenCalled()
    expect(onRecord.mock.calls[0][0]).toMatchObject({ id: 1 })

    emu.dispose()
  })

  it("selectedTable.create routes through applyUserActions", async () => {
    const emu = createGristEmulator({ document: presets.todoList(), widgetInteraction: { access_level: "full" } })
    const g = emu.grist!
    const result = await g.selectedTable.create({ fields: { title: "New", done: false, priority: "low" } })
    expect(result).toMatchObject({ id: 4 })
    expect(emu.state.tables.get("Tasks")!.rows.length).toBe(4)
    emu.dispose()
  })

  it("selectedTable.update mutates and emits onRecord", async () => {
    const emu = createGristEmulator({ document: presets.todoList(), widgetInteraction: { access_level: "full" } })
    const g = emu.grist!
    const onRecord = vi.fn()
    g.onRecord(onRecord)
    await g.ready()
    await flush()

    onRecord.mockClear()
    await g.selectedTable.update({ id: 1, fields: { title: "Buy oat" } })
    await flush()

    expect(onRecord).toHaveBeenCalled()
    const last = onRecord.mock.calls.at(-1)![0]
    expect(last).toMatchObject({ id: 1, title: "Buy oat" })
    emu.dispose()
  })

  it("setOptions emits onOptions with the merged value", async () => {
    const emu = createGristEmulator({ document: presets.todoList() })
    const g = emu.grist!
    const cb = vi.fn()
    g.onOptions(cb)
    await g.setOptions({ theme: "dark" })
    await flush()
    expect(cb).toHaveBeenCalled()
    expect(cb.mock.calls.at(-1)![0]).toEqual({ theme: "dark" })
  })

  it("docApi.fetchTable returns columnar data", async () => {
    const emu = createGristEmulator({ widgetInteraction: { access_level: "full" }, document: presets.todoList() })
    const data = await emu.grist!.docApi.fetchTable("Tasks")
    expect(data.id).toEqual([1, 2, 3])
    expect(data.title).toEqual(["Buy milk", "Write the SOTA emulator", "Ship it"])
    emu.dispose()
  })

  it("docApi.fetchTable needs full access, as in Grist", async () => {
    const emu = createGristEmulator({ document: presets.todoList(), widgetInteraction: { access_level: "read table" } })
    await expect(emu.grist!.docApi.fetchTable("Tasks")).rejects.toThrow("Access not granted")
    emu.dispose()
  })

  it("fetchSelectedTable transposes to rows when format=rows (parity with production wrapper)", async () => {
    // Inline parity with `grist-plugin-api.js`: callers must see rows when
    // they ask for rows, even though the underlying host stub now always
    // returns columnar. Without this, widgets that go through `useGrist`'s
    // `fetchSelectedTable` would silently get the wrong shape compared to
    // production.
    const emu = createGristEmulator({ document: presets.todoList() })
    const g = emu.grist!
    const rows = (await g.fetchSelectedTable({ format: "rows" })) as unknown as Record<
      string,
      unknown
    >[]
    expect(Array.isArray(rows)).toBe(true)
    expect(rows).toHaveLength(3)
    expect(rows[0]).toMatchObject({ id: 1, title: "Buy milk" })

    const columnar = (await g.fetchSelectedTable({ format: "columns" })) as Record<
      string,
      unknown[]
    >
    expect(Array.isArray(columnar)).toBe(false)
    expect(columnar.id).toEqual([1, 2, 3])

    emu.dispose()
  })

  it("onRecords receives the row array — non-regression for the row-count bug", async () => {
    // Repro of the user-visible bug: in iframe mode `widget.records` was
    // never populated because the wrapper choked on rows-from-host. Inline
    // mode follows the same contract; assert the row array reaches the
    // listener.
    const emu = createGristEmulator({ document: presets.todoList() })
    const g = emu.grist!
    const onRecords = vi.fn()
    g.onRecords(onRecords, { keepEncoded: false, format: "rows" })
    await g.ready()
    await flush()
    expect(onRecords).toHaveBeenCalled()
    const lastRows = onRecords.mock.calls.at(-1)![0] as Record<string, unknown>[]
    expect(Array.isArray(lastRows)).toBe(true)
    expect(lastRows).toHaveLength(3)
    expect(lastRows[0]).toMatchObject({ id: 1, title: "Buy milk" })
    emu.dispose()
  })

  it("sends a date as Grist does: a Date decoded, a DateTime with its column's timezone, tagged with keepEncoded, seconds from docApi", async () => {
    const day = Date.UTC(2026, 10, 4) / 1000
    const emu = createGristEmulator({
      document: {
        generatedAt: "1970-01-01T00:00:00.000Z",
        docName: "Visits",
        mode: "schema+data",
        tables: {
          Visits: {
            columns: { On: { type: "Date" }, At: { type: "DateTime:Europe/Paris" }, Count: { type: "Int" } },
            rows: [{ id: 1, On: day, At: day + 3600, Count: day }, { id: 2, On: null, At: null, Count: 0 }],
          },
        },
      },
    })
    const g = emu.grist!
    await g.ready({ requiredAccess: "full" })
    const [row, blank] = (await g.fetchSelectedTable({ format: "rows", keepEncoded: false })) as Record<string, unknown>[]
    expect(row.On).toEqual(new Date(day * 1000))
    expect(row.At).toBeInstanceOf(Date)
    expect(row.At).toMatchObject({ timezone: "Europe/Paris" })
    expect((row.At as Date).getTime()).toBe((day + 3600) * 1000)
    // Only a date column's number is a date, and an empty cell stays empty.
    expect(row.Count).toBe(day)
    expect(blank).toMatchObject({ On: null, At: null })
    expect(await g.fetchSelectedRecord(1, { keepEncoded: false })).toMatchObject({ On: new Date(day * 1000) })
    expect(await g.fetchSelectedRecord(1, { keepEncoded: true })).toMatchObject({ On: ["d", day], At: ["D", day + 3600, "Europe/Paris"], Count: day })
    expect(await g.docApi.fetchTable("Visits")).toMatchObject({ On: [day, null], At: [day + 3600, null] })
    emu.dispose()
  })

  it("sends a Date a row holds as it sends one stored in seconds (a Date decoded, tagged with keepEncoded, from docApi seconds in a date column and the tag in another), and an array as a list", async () => {
    const day = Date.UTC(2026, 10, 4) / 1000
    const emu = createGristEmulator({
      document: {
        generatedAt: "1970-01-01T00:00:00.000Z",
        docName: "Visits",
        mode: "schema+data",
        tables: {
          Visits: {
            columns: { On: { type: "Date" }, At: { type: "DateTime:Europe/Paris" }, Seen: { type: "Any" }, Tags: { type: "Any" } },
            rows: [{ id: 1, On: new Date(day * 1000), At: new Date((day + 3600) * 1000), Seen: new Date(day * 1000), Tags: ["red", "blue"] }],
          },
        },
      },
    })
    const g = emu.grist!
    await g.ready({ requiredAccess: "full" })
    const [row] = (await g.fetchSelectedTable({ format: "rows", keepEncoded: false })) as Record<string, unknown>[]
    expect(row.On).toEqual(new Date(day * 1000))
    expect(row.On).not.toHaveProperty("timezone")
    expect(row.At).toBeInstanceOf(Date)
    expect(row.At).toMatchObject({ timezone: "Europe/Paris" })
    expect((row.At as Date).getTime()).toBe((day + 3600) * 1000)
    // A date in a column of any type is a date still, as Grist's ["d", …] is.
    expect(row.Seen).toEqual(new Date(day * 1000))
    expect(await g.fetchSelectedRecord(1, { keepEncoded: false })).toMatchObject({ On: new Date(day * 1000) })
    expect(await g.fetchSelectedRecord(1, { keepEncoded: true })).toMatchObject({ On: ["d", day], At: ["D", day + 3600, "Europe/Paris"], Seen: ["d", day] })
    expect(await g.docApi.fetchTable("Visits")).toMatchObject({ On: [day], At: [day + 3600], Seen: [["d", day]], Tags: [["L", "red", "blue"]] })
    // The row's own Date is not the one sent: a widget that changes what it reads changes no stored cell.
    ;(row.On as Date).setTime(0)
    expect(await g.fetchSelectedRecord(1, { keepEncoded: false })).toMatchObject({ On: new Date(day * 1000) })
    emu.dispose()
  })

  it("decodes a date stored with its tag, as a column that isn't a date's holds it", async () => {
    const day = Date.UTC(2026, 10, 4) / 1000
    const emu = createGristEmulator({
      document: {
        generatedAt: "1970-01-01T00:00:00.000Z",
        docName: "Visits",
        mode: "schema+data",
        tables: {
          Visits: {
            columns: { Seen: { type: "Any" }, Met: { type: "Any" }, Tags: { type: "ChoiceList" } },
            rows: [
              { id: 1, Seen: ["d", day], Met: ["D", day + 3600, "Europe/Paris"], Tags: ["L", "d", "D"] },
              { id: 2, Tags: ["C", "D"] },
              { id: 3, Tags: ["R", "G", "B"] },
              { id: 4, Tags: ["O"] },
            ],
          },
        },
      },
    })
    const g = emu.grist!
    await g.ready({ requiredAccess: "full" })
    const [row, ...others] = (await g.fetchSelectedTable({ format: "rows", keepEncoded: false })) as Record<string, unknown>[]
    expect(row.Seen).toEqual(new Date(day * 1000))
    expect(row.Seen).not.toHaveProperty("timezone")
    expect(row.Met).toBeInstanceOf(Date)
    expect(row.Met).toMatchObject({ timezone: "Europe/Paris" })
    expect((row.Met as Date).getTime()).toBe((day + 3600) * 1000)
    // A list of choices that starts with the same letter is a list.
    expect(row.Tags).toEqual(["d", "D"])
    expect(others.map(({ Tags }) => Tags)).toEqual([["C", "D"], ["R", "G", "B"], ["O"]])
    await expect(g.docApi.applyUserActions([["UpdateRecord", "Visits", 1, { Tags: ["D", "C"] }]])).rejects.toThrow("Not modelled by the emulator")
    const stored = { Seen: ["d", day], Met: ["D", day + 3600, "Europe/Paris"] }
    expect(await g.fetchSelectedRecord(1, { keepEncoded: true })).toMatchObject(stored)
    const visits = await g.docApi.fetchTable("Visits")
    expect([visits.Seen![0], visits.Met![0]]).toEqual([stored.Seen, stored.Met])
    emu.dispose()
  })

  it("setCursorPos fires onRecord for the new row", async () => {
    const emu = createGristEmulator({ document: presets.todoList() })
    const g = emu.grist!
    const cb = vi.fn()
    g.onRecord(cb)
    await g.ready()
    await flush()

    cb.mockClear()
    await g.setCursorPos({ rowId: 2 })
    await flush()
    const last = cb.mock.calls.at(-1)![0]
    expect(last).toMatchObject({ id: 2 })
    emu.dispose()
  })

  it("declared columns alone do not produce mappings (manual only)", async () => {
    const emu = createGristEmulator({ document: presets.todoList() })
    const g = emu.grist!
    await g.ready({
      columns: [{ name: "title" }, { name: "done", optional: true }, { name: "missing", optional: true }],
    })
    const mappings = await g.sectionApi.mappings()
    expect(mappings).toBeNull()
    emu.dispose()
  })

  it("setColumnMappings sets manual mappings and re-emits onRecord", async () => {
    const emu = createGristEmulator({ document: presets.todoList() })
    const g = emu.grist!
    const onRecord = vi.fn()
    g.onRecord(onRecord)
    await g.ready({
      columns: [{ name: "title" }, { name: "done", optional: true }],
    })
    await flush()
    onRecord.mockClear()
    emu.setColumnMappings({ title: "done", done: "title" })
    await flush()
    expect(onRecord).toHaveBeenCalled()
    expect(onRecord.mock.calls.at(-1)![1]).toEqual({ title: "done", done: "title" })
    const raw = onRecord.mock.calls.at(-1)![0] as Record<string, unknown>
    const mapped = g.mapColumnNames(raw)
    expect(mapped).toEqual({ title: false, done: "Buy milk" })
    emu.setColumnMappings(undefined)
    await flush()
    expect(await g.sectionApi.mappings()).toBeNull()
    emu.dispose()
  })

  it("a mapped widget gets only its mapped columns, as from Grist; fetchTable still has them all", async () => {
    const emu = createGristEmulator({ widgetInteraction: { access_level: "full" }, document: presets.todoList() })
    const g = emu.grist!
    const onRecord = vi.fn()
    const onRecords = vi.fn()
    g.onRecord(onRecord)
    g.onRecords(onRecords)
    await g.ready({ columns: [{ name: "Title" }] })
    await flush()
    // Declared but not mapped yet: every column, as Grist sends before a mapping is saved.
    expect(Object.keys(onRecord.mock.calls.at(-1)![0] as object).sort()).toEqual(["done", "id", "priority", "title"])
    emu.setColumnMappings({ Title: "title" })
    await flush()
    expect(onRecord.mock.calls.at(-1)![0]).toEqual({ id: 1, title: "Buy milk" })
    expect(Object.keys((onRecords.mock.calls.at(-1)![0] as object[])[0]!).sort()).toEqual(["id", "title"])
    expect(Object.keys(await g.fetchSelectedTable()).sort()).toEqual(["id", "title"])
    expect(Object.keys(await g.docApi.fetchTable("Tasks")).sort()).toEqual(["done", "id", "priority", "title"])
    emu.dispose()
  })

  it("a reference arrives as the text its column shows, as from Grist; fetchTable keeps the row ids", async () => {
    const emu = createGristEmulator({
      widgetInteraction: { access_level: "full" },
      document: {
        generatedAt: "1970-01-01T00:00:00.000Z",
        docName: "Jobs",
        mode: "schema+data",
        tables: {
          Jobs: {
            columns: {
              Title: { type: "Text", colRef: 1 },
              Tech: { type: "Ref:People", colRef: 2, visibleColRef: 20 },
              Team: { type: "RefList:People", colRef: 3, visibleColRef: 20 },
              Raw: { type: "Ref:People", colRef: 4 },
            },
            rows: [{ id: 1, Title: "Boiler", Tech: 2, Team: ["L", 1, 2], Raw: 1 }],
          },
          People: { columns: { Name: { type: "Text", colRef: 20 } }, rows: [{ id: 1, Name: "Léa" }, { id: 2, Name: "Marc" }] },
        },
        selection: { tableId: "Jobs", rowId: 1 },
      },
    })
    const g = emu.grist!
    const onRecord = vi.fn()
    g.onRecord(onRecord)
    await g.ready()
    await flush()
    // A Ref without a visible column shows its row id: Grist sends the reference itself.
    expect(onRecord.mock.calls.at(-1)![0]).toEqual({ id: 1, Title: "Boiler", Tech: "Marc", Team: ["Léa", "Marc"], Raw: { tableId: "People", rowId: 1 } })
    expect((await g.docApi.fetchTable("Jobs")).Tech).toEqual([2])
    // Grist sends the reference when asked (expandRefs: false), and for cellFormat "typed".
    expect((await g.fetchSelectedRecord(1, { expandRefs: false } as never)).Tech).toEqual({ tableId: "People", rowId: 2 })
    expect((await g.fetchSelectedRecord(1, { cellFormat: "typed" } as never)).Tech).toEqual({ tableId: "People", rowId: 2 })
    // A write shows its new target's text at once.
    await g.selectedTable.update({ id: 1, fields: { Tech: 1 } })
    await flush()
    expect((onRecord.mock.calls.at(-1)![0] as Record<string, unknown>).Tech).toBe("Léa")
    emu.dispose()
  })

  it("a reference showing its row id keeps it, whatever helper columns follow", async () => {
    const emu = createGristEmulator({
      document: {
        generatedAt: "1970-01-01T00:00:00.000Z",
        docName: "Jobs",
        mode: "schema+data",
        tables: {
          Jobs: {
            columns: {
              Raw: { type: "Ref:People", colRef: 4, parentPos: 1 },
              gristHelper_RowConditionalRule: { type: "Any", colRef: 5, parentPos: 2, isFormula: true, formula: "True" },
            },
            rows: [{ id: 1, Raw: 2, gristHelper_RowConditionalRule: true }],
          },
          People: { columns: { Name: { type: "Text", colRef: 20 } }, rows: [{ id: 1, Name: "Léa" }, { id: 2, Name: "Marc" }] },
        },
        selection: { tableId: "Jobs", rowId: 1 },
      },
    })
    const g = emu.grist!
    await g.ready()
    expect((await g.fetchSelectedRecord(1)).Raw).toEqual({ tableId: "People", rowId: 2 })
    emu.dispose()
  })

  it("dispose() removes the global", () => {
    const emu = createGristEmulator({ document: presets.todoList() })
    expect((globalThis as unknown as { grist?: unknown }).grist).toBeDefined()
    emu.dispose()
    expect((globalThis as unknown as { grist?: unknown }).grist).toBeUndefined()
  })
})

function flush(times = 4): Promise<void> {
  let p: Promise<void> = Promise.resolve()
  for (let i = 0; i < times; i++) p = p.then(() => undefined)
  return p
}
