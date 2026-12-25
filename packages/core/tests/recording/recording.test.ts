/**
 * The emulator and the SDK's own reading, judged on what a real Grist answered
 * (recording.json): the same questions, asked by the same widget. What differs
 * is in differences.json, by reason, with what we say instead: a difference
 * that isn't there fails, and so does one that is there and is gone.
 */
import { afterEach, describe, expect, it } from "vitest"

import { createGristEmulator } from "../../src/emulator"
import { checkGristCell, decodeGristValue, encodeGristCell } from "../../src/sdk"
import differences from "./differences.json"
import { everyWay, fromNotation, toNotation } from "./notation.mjs"
import json from "./recording.json"
import { askingWidget, type Written } from "./widget.mjs"

type Columns = Record<string, { type: string; formula?: boolean; shows?: string; widgetOptions?: object }>
type Cell = Record<string, unknown>
/** What a real Grist answered, or the emulator. */
type Answers = {
  reads: Record<string, Record<string, Cell>>
  newRow: Cell
  writes: Record<string, Written[]>
  writesInFrench: Record<string, Written[]>
  mappings: { declared: ({ name: string; to: string | string[] | null; given: unknown } & Cell)[]; received: string[] }
  calls: ({ as: string; call: unknown[] } & Cell)[]
}
const recording = json as unknown as Answers & { columns: Columns; tables: Record<string, { columns: Columns; rows: Cell[] }> }

const TABLE = "Hard"
const text = (value: unknown) => JSON.stringify(value)
const mapEntries = <T, U>(of: Record<string, T>, map: (value: T, key: string) => U) =>
  Object.fromEntries(Object.entries(of).map(([key, value]) => [key, map(value, key)]))

/** Answers as lines: what is asked, and the answer. */
function lines({ reads, newRow, writes, writesInFrench, mappings, calls }: Answers): Record<string, unknown> {
  return Object.fromEntries([
    ...Object.entries(reads).flatMap(([col, cases]) => Object.entries(cases).map(([name, cell]) => [`read ${col}, ${name}`, cell])),
    ...Object.entries(newRow).map(([col, cell]) => [`new row, ${col}`, cell]),
    ...Object.entries(writes).flatMap(([col, list]) => list.map(({ write, ...did }) => [`write ${col} ${text(write)}`, did])),
    ...Object.entries(writesInFrench).flatMap(([col, list]) => list.map(({ write, ...did }) => [`write in French ${col} ${text(write)}`, did])),
    ...mappings.declared.map(({ name, given }) => [`map ${name}`, given]),
    ["map, the columns received", mappings.received],
    ...calls.map(({ as, call: [name, ...args], ...answer }) => [`as ${as}, ${String(name)}(${args.map(text).join(", ")})`, answer]),
  ])
}

const emulators: { dispose(): void }[] = []
afterEach(() => emulators.splice(0).forEach((emulator) => emulator.dispose()))

/** The recorded document in the emulator, each case of a column on its own row, and the widget that asks. */
function open(options: { selected?: string; access?: string; readOnly?: boolean; ready?: object; mappings?: Cell; listens?: boolean } = {}) {
  const cases = Object.entries(recording.reads)
  const rows = Array.from({ length: Math.max(...cases.map(([, cells]) => Object.keys(cells).length)) }, (_, i) => ({
    id: i + 1,
    ...Object.fromEntries(cases.flatMap(([col, cells]) => Object.values(cells).slice(i, i + 1).map(({ stored }) => [col, stored]))),
  }))
  const tables = { [TABLE]: { columns: recording.columns, rows }, ...recording.tables }
  const refs = Object.entries(tables).flatMap(([table, { columns }]) => Object.keys(columns).map((col) => `${table}.${col}`))
  const refOf = (table: string, col: string) => refs.indexOf(`${table}.${col}`) + 1
  const emulator = createGristEmulator({
    document: {
      generatedAt: "",
      tables: mapEntries(tables, ({ columns, rows }, table) => ({
        columns: mapEntries(columns, ({ type, formula, shows, widgetOptions }, col) => ({
          type,
          colRef: refOf(table, col),
          isFormula: Boolean(formula),
          widgetOptions: widgetOptions as Cell | undefined,
          ...(shows === undefined ? {} : { visibleColRef: refOf("People", shows) || -1 }),
        })),
        rows: rows as { id: number }[],
      })),
      selection: { tableId: options.selected ?? TABLE, mappings: options.mappings as never },
    },
    readOnly: options.readOnly,
  })
  emulators.push(emulator)
  const requiredAccess = options.access ?? "full"
  return { rows, widget: askingWidget(emulator.grist!, { ready: { requiredAccess, ...options.ready }, listens: options.listens }) }
}

/** The recording's questions, answered by the emulator. */
async function emulated(): Promise<Answers> {
  const { rows, widget } = open({ listens: true })
  const reads = await widget.readSection(TABLE, rows.map((row) => row.id))
  const valuesOf = (writes: Record<string, Written[]>) => mapEntries(writes, (list) => list.map(({ write }) => write))
  const declared = recording.mappings.declared.map(({ to: _to, given: _given, ...column }) => column)
  const mapped = open({ ready: { columns: declared }, mappings: Object.fromEntries(recording.mappings.declared.map(({ name, to }) => [name, to])) })
  const { mappings, received } = await mapped.widget.mappings()
  // Writes wake whoever listens: they go through a widget that doesn't.
  const writer = open().widget
  const callers: Record<string, ReturnType<typeof open>> = {
    editor: open(),
    "editor, on Open": open({ selected: "Open" }),
    "editor, access to the table only": open({ access: "read table" }),
    viewer: open({ readOnly: true }),
  }
  const calls: Answers["calls"] = []
  for (const { as, call } of recording.calls) calls.push({ as, call, ...(await callers[as]!.widget.call(...(call as [string]))) })
  return {
    reads: mapEntries(recording.reads, (cases, col) => Object.fromEntries(Object.keys(cases).map((name, i) => [name, reads[col]![i + 1]!]))),
    newRow: await writer.newRow(TABLE, Object.keys(recording.newRow)),
    writes: await writer.write(TABLE, valuesOf(recording.writes)),
    writesInFrench: await open().widget.write(TABLE, valuesOf(recording.writesInFrench), ["parsed"]),
    mappings: { declared: recording.mappings.declared.map((column) => ({ ...column, given: mappings?.[column.name] ?? null })), received },
    calls,
  }
}

/** Grist's own objects as `decodeGristValue` says them. */
function asDecoded(value: unknown): unknown {
  if (value === null || typeof value !== "object" || value instanceof Date) return value
  if (Array.isArray(value)) return value.map(asDecoded)
  const { name, message, details, value: unknownValue, tableId, rowId, rowIds } = value as Record<string, unknown>
  switch (value.constructor.name) {
    case "RaisedException":
      return { __error: true, type: name, message, traceback: details }
    case "CensoredValue":
      return { __censored: true }
    case "UnknownValue":
      return unknownValue
    case "Reference":
      return { __ref: true, tableId, rowId }
    case "ReferenceList":
      return (rowIds as number[]).map((id) => ({ __ref: true, tableId, rowId: id }))
  }
  return mapEntries(value as Cell, asDecoded)
}

/** What the SDK makes of each recorded cell, next to what it should. */
function readBySdk() {
  const expected: Record<string, unknown> = {}
  const sdk: Record<string, unknown> = {}
  for (const [col, cases] of Object.entries(recording.reads)) {
    const { type, formula } = recording.columns[col]!
    for (const [name, cell] of Object.entries(cases)) {
      const { stored, decodedIds } = everyWay(cell)
      const value = fromNotation(decodedIds)
      // The stored form, decoded by the SDK, says what Grist's own decoding does.
      expected[`decodeGristValue ${col}, ${name}`] = toNotation(asDecoded(value))
      sdk[`decodeGristValue ${col}, ${name}`] = toNotation(decodeGristValue(stored, { type }))
      // A typed read says the same of a cell the plugin API decoded and of the one it stores. (Any promises nothing.)
      const read = checkGristCell(type, value, { encoded: false })
      if (type !== "Any") {
        expected[`checkGristCell ${col}, ${name}`] = toNotation(read)
        sdk[`checkGristCell ${col}, ${name}`] = toNotation(checkGristCell(type, stored, { encoded: true }))
      }
      // A cell that is read then written back untouched stays as it was: Grist stores what the recording says it does of what is sent.
      if (!read.ok || formula) continue
      const sent = toNotation(encodeGristCell(type, read.value))
      const written = recording.writes[type.split(":")[0]!]!.find(({ write }) => text(write) === text(sent))
      expected[`encodeGristCell ${col}, ${name}`] = stored
      sdk[`encodeGristCell ${col}, ${name}`] = written ? written.stored : sent
    }
  }
  return { expected, sdk }
}

/** The differences listed, by question: what is answered instead of what Grist does. */
const listed: Record<string, unknown> = Object.assign({}, ...Object.values(differences))

/** The questions answered otherwise than listed (as Grist does, for one that isn't), and those listed for nothing. */
function unlisted(grist: Record<string, unknown>, ours: Record<string, unknown>) {
  const differs = (question: string) => text(ours[question]) !== text(grist[question])
  const asListed = (question: string) => question in listed && text(ours[question]) === text(listed[question])
  return {
    unlisted: Object.fromEntries(
      Object.keys(grist).flatMap((question) => (differs(question) && !asListed(question) ? [[question, { grist: grist[question], ours: ours[question] }]] : []))
    ),
    gone: Object.keys(grist).filter((question) => question in listed && !differs(question)),
  }
}

describe("on what a real Grist answered", () => {
  it("the emulator answers the same, but for the differences listed", async () => {
    expect(unlisted(lines(recording), lines(await emulated()))).toEqual({ unlisted: {}, gone: [] })
  })

  it("the SDK reads and writes back the same, but for the differences listed", () => {
    const { expected, sdk } = readBySdk()
    expect(unlisted(expected, sdk)).toEqual({ unlisted: {}, gone: [] })
  })

  it("every difference listed is about a question asked", () => {
    const asked = { ...lines(recording), ...readBySdk().expected }
    expect(Object.keys(listed).filter((question) => !(question in asked))).toEqual([])
  })
})
