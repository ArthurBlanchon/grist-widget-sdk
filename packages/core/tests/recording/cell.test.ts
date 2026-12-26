/**
 * The SDK's cell, judged on what a real Grist answered (recording.json):
 * whichever way a widget reads a cell it is the same one, and it is the one
 * Grist's own plugin API decodes; written back, Grist stores what it stored.
 */
import { describe, expect, it } from "vitest"

import { gristCellText, readGristCell, type GristCell, type GristTextColumn } from "../../src/sdk"
import { storeGristValue } from "../../src/sdk/helpers/grist-cell"
import { everyWay } from "./notation.mjs"
import json from "./recording.json"

type Written = { write: unknown; stored?: unknown }
const recording = json as unknown as {
  columns: Record<string, { type: string; formula?: boolean }>
  reads: Record<string, Record<string, Record<string, unknown>>>
  writes: Record<string, Written[]>
}
const cases = Object.entries(recording.reads).flatMap(([col, cells]) =>
  Object.entries(cells).map(([name, cell]) => ({ of: `${col}, ${name}`, ...recording.columns[col]!, ...everyWay(cell) }))
)
const base = (type: string) => type.split(":")[0]!
const isReference = (type: string) => /^Ref(List)?:/.test(type)

/** A cell as Grist's plugin API decodes it (in the recording's notation), said as ours: Grist's own opinion of what it is. */
function decodedByGrist(value: unknown, type: string): GristCell {
  if (typeof value === "string" && value !== "") return ["Any", "Text", "Choice"].includes(base(type)) ? { kind: "text", value } : { kind: "misfit", text: value }
  if (typeof value === "number") return { kind: "number", value }
  if (typeof value === "boolean") return { kind: "bool", value }
  if (Array.isArray(value) && value.length) {
    if (["RefList", "Attachments"].includes(base(type))) return { kind: "refs", value: value as number[], table: type.split(":")[1] ?? "_grist_Attachments" }
    return { kind: "list", value: value.map((item) => decodedByGrist(item, "Any")) }
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) return { kind: "empty" }
  const [[name, of], timezone] = Object.entries(value) as [[string, never], [string, string]?]
  const { tableId, rowId, rowIds, name: error, message, details, value: unknown } = Object(of) as Record<string, never>
  switch (name) {
    case "$GristDate":
      return { kind: "date", value: String(of).split("T")[0]! }
    case "$GristDateTime":
      return { kind: "datetime", value: new Date(of), timezone: timezone![1] }
    case "$Reference":
      return rowId ? { kind: "ref", value: rowId, table: tableId } : { kind: "empty" }
    case "$ReferenceList":
      return { kind: "refs", value: rowIds, table: tableId }
    case "$CensoredValue":
      return { kind: "hidden" }
    case "$UnknownValue":
      return { kind: "misfit", text: unknown }
    case "$RaisedException":
      return { kind: "error", name: error, message: [message, details].filter(Boolean).join(": ") }
  }
  return { kind: "dict", value: Object.fromEntries(Object.entries(value).map(([key, item]) => [key, decodedByGrist(item, "Any")])) }
}

describe("a cell of a real Grist", () => {
  it.each(cases)("is the same however it is read: $of", ({ type, stored, encoded, encodedIds, typed, decodedIds }) => {
    const cell = readGristCell(stored, type)
    expect(cell).toEqual(decodedByGrist(decodedIds, type))
    expect(readGristCell(typed, type)).toEqual(cell)
    // Read first without its column's type, as a widget that declares no column reads it.
    expect(readGristCell(readGristCell(typed), type)).toEqual(cell)
    expect(readGristCell(readGristCell(encodedIds), type)).toEqual(cell)
    expect(readGristCell(encodedIds, type)).toEqual(cell)
    // A reference is read by default as what its column shows: another cell, that `shown` holds.
    if (!isReference(type)) expect(readGristCell(encoded, type)).toEqual(cell)
  })

  it("written back as it was read, stays as it was", () => {
    const changed: Record<string, unknown> = {}
    for (const { of, type, formula, stored } of cases) {
      const cell = readGristCell(stored, type)
      if (formula || !("value" in cell || cell.kind === "empty")) continue
      const sent = storeGristValue(cell, type)
      const write = sent.ok && recording.writes[base(type)]!.find(({ write }) => JSON.stringify(write) === JSON.stringify(sent.stored))
      // What Grist does of a value the recording doesn't write is known for the values it writes: it stores what it is sent.
      const now = !sent.ok ? sent.message : write ? write.stored : sent.stored
      if (JSON.stringify(now) !== JSON.stringify(stored)) changed[of] = now
    }
    expect(changed).toEqual({
      // Two empty texts are one cell: the one written is the text Grist writes itself.
      "Text, null": "",
      "Choice, null": "",
      // Grist's formulas have no such year.
      "Date, the year 10000": 'not a day between the years 1 and 9999, written "2026-01-05"',
    })
  })
})

// Every text here is what Grist 1.7.22's own ValueFormatter gives, but "[Blank]", its grid's own word.
describe("a value written", () => {
  const sent = (type: string, value: unknown) => {
    const store = storeGristValue(value, type)
    return store.ok ? store.stored : store.message
  }

  // Each of these, sent to Grist as it is, is stored as another value, as text, or as an error cell.
  it.each<[type: string, value: unknown, refused: string]>([
    ["Int", 4.5, "not an integer of 32 bits"],
    ["Int", 1e21, "not an integer of 32 bits"],
    ["Numeric", "1,234", "not a number"],
    ["Numeric", Infinity, "not a number"],
    ["Bool", "true", "not true or false"],
    ["Date", "2026-02-30", 'not a day between the years 1 and 9999, written "2026-01-05"'],
    ["Date", new Date(0), 'not a day between the years 1 and 9999, written "2026-01-05"'],
    ["DateTime:America/New_York", new Date("0001-01-01T00:00:00Z"), "not a Date between the years 1 and 9999"],
    ["ChoiceList", "Red", "not a list of choices"],
    ["Ref:People", { kind: "ref", value: 2, table: "Tasks" }, "a row of Tasks, not of People"],
    ["RefList:People", [1, "2"], "not a list of row ids"],
    ["Text", { kind: "hidden" }, "not a value: CENSORED"],
    ["Any", { a: { kind: "error", name: "TypeError", message: "" } }, "not a value a cell can hold"],
    ["Any", { kind: "misfit", text: "5" }, "not a value a cell can hold"],
    ["Date", { kind: "misfit", text: "Invalid date" }, "not a value: Invalid date"],
  ])("in %s, %j is refused: %s", (type, value, refused) => {
    expect(sent(type, value)).toBe(refused)
  })

  it("is sent as Grist stores it", () => {
    expect(sent("Date", "2026-11-12")).toBe(1794441600)
    // A first choice "L" is a choice, not the list's tag.
    expect(sent("ChoiceList", ["L", "Red"])).toEqual(["L", "L", "Red"])
    expect([sent("Text", null), sent("Bool", null), sent("Ref:People", null), sent("Date", null), sent("ChoiceList", [])]).toEqual(["", false, 0, null, null])
    // In an Any column a value has to say what it is.
    expect(sent("Any", [new Date(0), { kind: "date", value: "1970-01-02" }, "x"])).toEqual(["L", ["D", 0, "UTC"], ["d", 86400], "x"])
    // A dict of the document's own that looks like a cell is a dict.
    expect(sent("Any", { kind: "number", value: 5, unit: "kg" })).toEqual(["O", { kind: "number", value: 5, unit: "kg" }])
  })
})

describe("a cell's text, as Grist's grid writes it", () => {
  const EN = "en-US"
  const FR = "fr-FR"
  const paris = "DateTime:Europe/Paris"
  it.each<[raw: unknown, column: GristTextColumn, locale: string, text: string]>([
    [1234.5, { type: "Numeric" }, FR, "1234,5"],
    [1234.5, { type: "Any" }, FR, "1234.5"],
    [-1234.5, { type: "Numeric", widgetOptions: { numMode: "currency", numSign: "parens" } }, EN, "($1,234.50)"],
    [0.256, { type: "Numeric", widgetOptions: { numMode: "percent", maxDecimals: 1 } }, EN, "25.6%"],
    [1794441600, { type: "Date", widgetOptions: { dateFormat: "dddd Do MMM YY" } }, FR, "Thursday 12th Nov 26"],
    // The first day of 2027, in the last ISO week of 2026.
    [1798761600, { type: "Date", widgetOptions: { dateFormat: "[W]WW GGGG, [Q]Q, dd DDDD" } }, EN, "W53 2026, Q1, Fr 001"],
    [1794533400, { type: paris }, EN, "2026-11-13 2:30am"],
    [1794533400, { type: paris, widgetOptions: { dateFormat: "DD/MM/YYYY", timeFormat: "HH[h]mm Z" } }, EN, "13/11/2026 02h30 +01:00"],
    [["D", 1794533400, "Europe/Paris"], { type: "Any" }, EN, "2026-11-13 02:30:00+01:00"],
    [["L", "Red, Blue", 'the "L"'], { type: "ChoiceList" }, EN, '"Red, Blue", "the ""L"""'],
    [["L", ["L", "a"], ["d", 0], null], { type: "Any" }, EN, '[["a"], 1970-01-01, null]'],
    [["O", { b: 1, a: "x" }], { type: "Any" }, EN, '{"a": "x", "b": 1}'],
    [["E", "ZeroDivisionError"], { type: "Numeric" }, EN, "#DIV/0!"],
    [["E", "InvalidTypedValue", "Date", "soon"], { type: "Any" }, EN, "#Invalid Date: soon"],
    [["C"], { type: "Date" }, EN, "CENSORED"],
    ["soon", { type: "Date" }, EN, "soon"],
  ])("%j in %j, %s: %s", (raw, column, locale, text) => {
    expect(gristCellText(readGristCell(raw, column.type), column, { locale })).toBe(text)
  })

  it("of a reference is what its column shows for the row, not the row's id", () => {
    const people = { type: "Ref:People", shows: { type: "Date", widgetOptions: { dateFormat: "YYYY" } } }
    const ref = (shown?: GristCell): GristCell => ({ kind: "ref", value: 5, table: "People", shown })
    expect(gristCellText(ref({ kind: "date", value: "1815-12-10" }), people)).toBe("1815")
    expect(gristCellText(ref({ kind: "hidden" }), people)).toBe("CENSORED")
    expect(gristCellText(ref({ kind: "empty" }), people)).toBe("[Blank]")
    expect(gristCellText(ref(), people)).toBe("People[5]")
    const refs: GristCell = { kind: "refs", value: [1, 3], table: "People", shown: [{ kind: "text", value: "Ada, Countess" }, { kind: "empty" }] }
    expect(gristCellText(refs)).toBe('"Ada, Countess", [Blank]')
    // A column that shows nothing: Grist sends the row's bare id, as for a number that is that id.
    const five: GristCell = { kind: "number", value: 5 }
    expect(gristCellText(ref(five), { type: "Ref:People" })).toBe("People[5]")
    expect(gristCellText(ref(five), { type: "Ref:People", shows: { type: "Int" } })).toBe("5")
    expect(gristCellText({ kind: "refs", value: [5], table: "People", shown: [five] }, { type: "RefList:People" })).toBe("People[5]")
    expect(gristCellText({ kind: "refs", value: [1], table: "" }, { type: "RefList:People" })).toBe("People[1]")
    // Before 1.7.12, nothing says that it is a list of references, or of files.
    expect(gristCellText(readGristCell(["L", 1, 3]), { type: "RefList:People" })).toBe("People[1], People[3]")
    expect(gristCellText(readGristCell(["L", 1, 3]), { type: "Attachments" })).toBe("2 files")
    expect(gristCellText(readGristCell(["L", "Red"]), { type: "RefList:People,ChoiceList" })).toBe("Red")
  })
})
