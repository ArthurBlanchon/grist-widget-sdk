/**
 * What a cell holds, whichever way Grist sent it: one closed type, the one
 * place that reads Grist's encoding (`readGristCell`), and the one that
 * writes it (`storeGristValue`).
 *
 * Judged on what a real Grist answers (tests/recording/): with its column's
 * type, any encoded form of a cell gives the same `GristCell`.
 */

import { plainText } from "./grist-cell-text"
import { isGristDate, isGristInt, offsetAt } from "./grist-input"

/**
 * A cell. `kind` says what it holds, and only a value has a `value`:
 *
 * - `text` (a Choice too), `number`, `bool`;
 * - `date`, its day (`"2026-01-05"`), and `datetime`, the instant and the
 *   time zone it is read in;
 * - `list` (a ChoiceList's choices, a formula's list) and `dict`, of cells;
 * - `ref`, a row's id, and `refs`, several (an Attachments column's files
 *   too). `shown` is what their column shows for them, when it was read: for a
 *   list, an item each, or one alone when the whole list is an error or hidden.
 *   `table` is `""` where Grist doesn't say it (`refs`, before 1.7.12).
 *
 * What isn't a value:
 *
 * - `empty`: nothing, an empty text or list, no row;
 * - `hidden`: the access rules hide it from this person;
 * - `misfit`: something its column doesn't take, which Grist keeps as text
 *   ("soon" in a Date column) and shows in red;
 * - `error`: its formula failed;
 * - `pending`: Grist hasn't computed it yet.
 */
export type GristCell =
  | { kind: "text"; value: string }
  | { kind: "number"; value: number }
  | { kind: "bool"; value: boolean }
  | { kind: "date"; value: string }
  | { kind: "datetime"; value: Date; timezone: string }
  | { kind: "list"; value: GristCell[] }
  | { kind: "dict"; value: Record<string, GristCell> }
  | { kind: "ref"; value: number; table: string; shown?: GristCell }
  | { kind: "refs"; value: number[]; table: string; shown?: GristCell[] }
  | { kind: "empty" }
  | { kind: "hidden" }
  | { kind: "misfit"; text: string }
  | { kind: "error"; name: string; message: string }
  | { kind: "pending" }

type Kind = GristCell["kind"]

/** What a column of each type holds. A type that isn't here (Any, or one Grist keeps for itself) holds anything. */
const HOLDS = new Map<string, Kind>([
  ["Text", "text"],
  ["Choice", "text"],
  ["Numeric", "number"],
  ["Int", "number"],
  ["Bool", "bool"],
  ["Date", "date"],
  ["DateTime", "datetime"],
  ["ChoiceList", "list"],
  ["Ref", "ref"],
  ["RefList", "refs"],
  ["Attachments", "refs"],
])

/** What each kind of cell has beside its `kind`. */
const FIELDS = new Map<unknown, string[]>(
  Object.entries({
    text: ["value"],
    number: ["value"],
    bool: ["value"],
    date: ["value"],
    datetime: ["value", "timezone"],
    list: ["value"],
    dict: ["value"],
    ref: ["value", "table", "shown"],
    refs: ["value", "table", "shown"],
    empty: [],
    hidden: [],
    misfit: ["text"],
    error: ["name", "message"],
    pending: [],
  } satisfies Record<Kind, string[]>)
)

type ColumnType = {
  /** The kinds its cells are, null for a column that holds anything. */
  holds: ReadonlySet<Kind> | null
  /** The table its references are to. */
  table: string
  timezone: string
}
/** Each type is read once: this is asked for every cell of every row. */
const types = new Map<string, ColumnType>()

/** A type as Grist writes it (`"Ref:People"`), or as a widget declares it (`"Date,DateTime"`). */
function columnType(type: string | undefined): ColumnType {
  const key = type || "Any"
  let read = types.get(key)
  if (!read) {
    const accepted = key.split(",").map((one) => one.trim().split(":"))
    const kinds = accepted.map(([base]) => HOLDS.get(base!))
    const argument = (...bases: string[]) => accepted.find(([base]) => bases.includes(base!))?.[1]
    read = {
      holds: kinds.every((kind) => kind !== undefined) ? new Set(kinds) : null,
      table: argument("Ref", "RefList") ?? (key === "Attachments" ? "_grist_Attachments" : ""),
      timezone: argument("DateTime") || "UTC",
    }
    types.set(key, read)
  }
  return read
}

const EMPTY: GristCell = Object.freeze({ kind: "empty" })
const misfit = (text: string): GristCell => ({ kind: "misfit", text })
const isIds = (ids: unknown): ids is number[] => Array.isArray(ids) && ids.every((id) => typeof id === "number")

function asText(value: unknown): string {
  try {
    return String(value)
  } catch {
    return typeof value
  }
}

/** Grist's seconds as a day, or as an instant when there is a time zone. Past what a date can hold, Grist says so. */
function dateCell(seconds: unknown, timezone?: string): GristCell {
  const date = new Date(typeof seconds === "number" ? seconds * 1000 : NaN)
  if (Number.isNaN(date.getTime())) return misfit("Invalid date")
  return timezone === undefined ? { kind: "date", value: date.toISOString().split("T")[0]! } : { kind: "datetime", value: date, timezone }
}

/** An object by keys that a document chose: "constructor" or "__proto__" is a key like another, and one that isn't there is undefined. */
const Keyed = function () {} as unknown as new () => Record<string, never>
// Rather than Object.create(null), which browsers keep as a slow hash table: a table makes one per row.
Keyed.prototype = Object.create(null)

/** @internal An empty object by keys that a document chose. */
export const keyed = <T>(): Record<string, T> => new Keyed()

/** @internal The same keys, each value mapped. */
export function mapKeys<T, U>(of: Record<string, T>, map: (value: T, key: string) => U): Record<string, U> {
  const out = keyed<U>()
  for (const key of Object.keys(of)) out[key] = map(of[key]!, key)
  return out
}

/** A value by what it says of itself: `"hello"`, `["d", 1794441600]`. */
function selfDescribed(raw: unknown): GristCell {
  if (raw === null || raw === undefined) return EMPTY
  if (typeof raw === "string") return { kind: "text", value: raw }
  if (typeof raw === "boolean") return { kind: "bool", value: raw }
  if (typeof raw === "number") return Number.isFinite(raw) ? { kind: "number", value: raw } : misfit(String(raw))
  if (!Array.isArray(raw)) return misfit(asText(raw))
  const [code, a, b, c] = raw as unknown[]
  switch (code) {
    case "L":
      return { kind: "list", value: raw.slice(1).map(selfDescribed) }
    case "O":
      if (typeof a !== "object" || a === null) break
      return { kind: "dict", value: mapKeys(a as Record<string, unknown>, selfDescribed) }
    case "d":
      return dateCell(a)
    case "D":
      return dateCell(a, typeof b === "string" ? b : "UTC")
    case "R":
      if (typeof b !== "number") break
      return { kind: "ref", value: b, table: asText(a) }
    case "r":
      if (!isIds(b)) break
      return { kind: "refs", value: b, table: asText(a) }
    case "C":
      return { kind: "hidden" }
    case "P":
      return { kind: "pending" }
    case "E":
      // The text a formula tripped on comes after what it should have been: "Date", "soon".
      return { kind: "error", name: asText(a), message: [b, a === "InvalidTypedValue" ? c : undefined].filter((v) => v !== undefined && v !== null).map(asText).join(": ") }
    case "U":
      return misfit(asText(a))
  }
  return misfit(asText(raw))
}

/**
 * The cell that a raw value is, in a column of this type.
 *
 * `raw` is what Grist sends for a cell, whichever way it was asked: as it is
 * stored (the REST API, `docApi.fetchTable`) or with its kind (`cellFormat:
 * "typed"`). `type` says what a stored number or list is, and what doesn't
 * belong in the column. In an `Any` column, or without a type, a cell is what
 * it says of itself.
 *
 * It is also a cell already read without its column's type, as those of a
 * widget that declares no column are: it then says what doesn't belong.
 *
 * A stored cell needs its column's own type, from `listColumns()`:
 * `"DateTime:Europe/Paris"`. A type as a widget declares it (`"Date,DateTime"`,
 * or `"DateTime"`) doesn't say which of the two a stored number is, nor in
 * which time zone: it is only for a cell that comes with its kind.
 *
 * ```ts
 * readGristCell(1767571200, "Date") // { kind: "date", value: "2026-01-05" }
 * readGristCell(["d", 1767571200])  // the same
 * readGristCell("soon", "Date")     // { kind: "misfit", text: "soon" }
 * ```
 */
export function readGristCell(raw: unknown, type?: string): GristCell {
  const { holds, table, timezone } = columnType(type)
  const items = isCell(raw) ? raw.kind === "list" && raw.value.map((item) => "value" in item && item.value) : Array.isArray(raw) && raw[0] === "L" && raw.slice(1)
  let value = raw
  if (holds && typeof raw === "number" && !holds.has("number")) {
    if (holds.has("date")) value = ["d", raw]
    else if (holds.has("datetime")) value = ["D", raw, timezone]
    else if (holds.has("ref")) value = ["R", table, raw]
    else if (holds.has("bool") && (raw === 0 || raw === 1)) value = raw === 1
  } else if (holds?.has("refs") && items && isIds(items)) {
    value = ["r", table, items]
  }
  const cell = isCell(value) ? value : selfDescribed(value)
  if (cell.kind === "ref" && cell.value <= 0) return EMPTY
  if ((cell.kind === "text" || cell.kind === "list" || cell.kind === "refs") && cell.value.length === 0) return EMPTY
  return holds && "value" in cell && !holds.has(cell.kind) ? misfit(plainText(cell)) : cell
}

/** @internal What `storeGristValue` returns: the value to send Grist, or why the column doesn't take it. */
export type GristStored = { ok: true; stored: unknown } | { ok: false; message: string }

const stored = (value: unknown): GristStored => ({ ok: true, stored: value })
const refused = (message: string): GristStored => ({ ok: false, message })
const isRowId = (id: unknown): id is number => typeof id === "number" && id > 0 && isGristInt(id)

/**
 * A row that `w.write()` adds, for a reference to it in the same write: it has no id until Grist
 * gives it one. Not a cell, nor a value: only the door (write-door.ts) knows where it can go.
 */
export class GristNewRow {
  /** `id` is below zero. Grist puts the real one in the references that come later in the same write, of a Ref column alone: 1.7.10 keeps it in a RefList. */
  constructor(
    readonly table: string,
    readonly id: number
  ) {}
}

/** The seconds of a day, `"2026-01-05"`; null for one the calendar or Grist's formulas don't have. */
function secondsOf(day: unknown): number | null {
  const t = typeof day === "string" && /^\d{4}-\d\d-\d\d$/.test(day) ? Date.parse(`${day}T00:00:00Z`) : NaN
  // February 30 is read as March 2 by some browsers.
  return isGristDate(t) && new Date(t).toISOString().startsWith(day as string) ? t / 1000 : null
}

/** Grist's formulas read a date and time on its column's clock: both have to be a date they know. */
const isInstant = (date: Date, timezone: string): boolean => isGristDate(date.getTime()) && isGristDate(date.getTime() + offsetAt(date.getTime(), timezone))

/** @internal Whether a value is a cell, and not a dict of the document's own with a "kind": that one has keys no cell has. */
export function isCell(value: unknown): value is GristCell {
  if (typeof value !== "object" || value === null) return false
  const fields = FIELDS.get((value as GristCell).kind)
  return !!fields && Object.keys(value).every((key) => key === "kind" || fields.includes(key))
}

/** A value as it is encoded where nothing else says what it is: an Any column, a list's items. Undefined for what Grist doesn't store. */
function selfDescribing(value: unknown): unknown {
  const cell = isCell(value) ? value : null
  const held = cell && "value" in cell ? cell.value : value
  switch (cell?.kind) {
    case "date":
      return secondsOf(held) === null ? undefined : ["d", secondsOf(held)]
    case "ref":
      return ["R", cell.table, held]
    case "refs":
      return cell.table ? ["r", cell.table, held] : ["L", ...cell.value]
    case "empty":
      return null
    // Its text is what Grist writes for it, which may be a number or a date here.
    case "misfit":
    case "hidden":
    case "error":
    case "pending":
      return undefined
  }
  if (held === null || held === undefined) return null
  if (held instanceof Date) {
    const timezone = cell?.kind === "datetime" ? cell.timezone : "UTC"
    return isInstant(held, timezone) ? ["D", held.getTime() / 1000, timezone] : undefined
  }
  if (held instanceof GristNewRow) return undefined
  if (typeof held === "object") {
    const items = Object.entries(held).map(([key, item]) => [key, selfDescribing(item)] as const)
    if (items.some(([, item]) => item === undefined)) return undefined
    return Array.isArray(held) ? ["L", ...items.map(([, item]) => item)] : ["O", Object.fromEntries(items)]
  }
  return typeof held === "string" || typeof held === "boolean" || Number.isFinite(held) ? held : undefined
}

/**
 * @internal The inverse of `readGristCell`: a value, as `mappedRecord` gives
 * it, or a cell, as Grist stores it in a column of this type (a date's
 * seconds, a list's `["L", …]`, a row's id), or why the column doesn't take
 * it. `null` empties the cell.
 */
export function storeGristValue(value: unknown, type?: string): GristStored {
  const { holds, table, timezone } = columnType(type)
  const row = [value].flat().find((one) => one instanceof GristNewRow)
  if (row) return refused(`a new row of ${row.table}, which only a Ref column to ${row.table} takes, in the write that adds it`)
  if (!holds) {
    const any = selfDescribing(value)
    return any === undefined ? refused("not a value a cell can hold") : stored(any)
  }
  let given = value
  if (isCell(value)) {
    // The text that a column of this kind holds already: Grist keeps it here as it did there. A date out of range has none.
    if (value.kind === "misfit" && value.text !== "Invalid date") return stored(value.text)
    if (!("value" in value) && value.kind !== "empty") return refused(`not a value: ${plainText(value)}`)
    if ("table" in value && value.table && table && value.table !== table) return refused(`a row of ${value.table}, not of ${table}`)
    given = value.kind === "list" ? value.value.map((item) => ("value" in item ? item.value : null)) : "value" in value ? value.value : null
  }
  if (given === null || given === undefined) return stored(holds.has("text") ? "" : holds.has("bool") ? false : holds.has("ref") ? 0 : null)
  if (holds.has("text") && typeof given === "string") return stored(given)
  if (holds.has("bool") && typeof given === "boolean") return stored(given)
  if (holds.has("number") && Number.isFinite(given)) return type === "Int" && !isGristInt(given as number) ? refused("not an integer of 32 bits") : stored(given)
  if (holds.has("date") && secondsOf(given) !== null) return stored(secondsOf(given))
  if (holds.has("datetime") && given instanceof Date && isInstant(given, timezone)) return stored(given.getTime() / 1000)
  if (holds.has("ref") && isRowId(given)) return stored(given)
  if (Array.isArray(given) && ((holds.has("refs") && given.every(isRowId)) || (holds.has("list") && given.every((item) => typeof item === "string")))) {
    return stored(given.length ? ["L", ...given] : null)
  }
  return refused(`not ${TAKES[[...holds][0]!]}`)
}

/** What a column takes, for the message of a write it refuses. */
const TAKES: Partial<Record<Kind, string>> = {
  text: "text",
  number: "a number",
  bool: "true or false",
  date: 'a day between the years 1 and 9999, written "2026-01-05"',
  datetime: "a Date between the years 1 and 9999",
  list: "a list of choices",
  ref: "a row id: `null` empties it",
  refs: "a list of row ids",
}
