import { checkGristCell, encodeGristCell, type GristColumnInfo } from "grist-widget-sdk"

import { fromStored } from "../stored"
import { numberStyle, numberText, type NumberStyle } from "./number"

/** How a column is edited in the form. */
export type FieldKind = "text" | "longText" | "number" | "int" | "bool" | "date" | "datetime" | "choice" | "choiceList" | "ref" | "files" | "readonly"

export type Field = {
  colId: string
  label: string
  type: string
  kind: FieldKind
  choices: string[]
  /** Ref, RefList: the referenced table, and the column its cells show. Attachments: the files' table, and their names. */
  refTable?: string
  visibleCol?: string
  /** DateTime: the column's time zone. */
  timeZone: string
  /** Numeric, Int: the column's number format, for a field that is only shown. */
  number?: NumberStyle
}

/** What a field holds while it is edited: text for boxes and lists, a flag, the chosen choices, or the files' ids. */
export type FormValue = string | boolean | string[]

const EDITABLE: Record<string, FieldKind> = {
  Text: "text",
  Any: "text",
  Numeric: "number",
  Int: "int",
  Bool: "bool",
  Date: "date",
  DateTime: "datetime",
  Choice: "choice",
  ChoiceList: "choiceList",
  Ref: "ref",
  Attachments: "files",
}

export function fieldOf(col: GristColumnInfo): Field {
  const type = col.type ?? "Any"
  const [base = "Any", ...rest] = type.split(":")
  const arg = rest.join(":")
  // An empty column is a formula column with no formula: Grist makes it a data column on the first entry.
  const formula = Boolean(col.isFormula && col.formula?.trim())
  let kind = formula ? "readonly" : (EDITABLE[base] ?? "readonly")
  if (kind === "text" && col.widgetOptions?.wrap === true) kind = "longText"
  const choices = Array.isArray(col.widgetOptions?.choices) ? col.widgetOptions.choices.filter((c): c is string => typeof c === "string") : []
  return {
    colId: col.colId,
    label: col.label?.trim() || col.colId,
    type,
    kind,
    choices,
    refTable: base === "Ref" || base === "RefList" ? arg : base === "Attachments" ? "_grist_Attachments" : undefined,
    visibleCol: base === "Attachments" ? "fileName" : col.visibleCol,
    timeZone: base === "DateTime" && arg ? arg : "UTC",
    number: numberStyle(type, col.widgetOptions),
  }
}

/**
 * Where a cell comes from, and what a field that can't be edited needs to
 * read as its column shows it. `stored`: the cell is the table's own
 * (`fetchRows(tableId)`), Grist's stored form: a list tagged `"L"`, a
 * reference a row id, a value of an Any column tagged (`["d", seconds]`).
 * Otherwise it is the section's, decoded: a list is its items (a first
 * choice "L" or "E" is a choice, #133, #135), a reference the text it
 * shows, never a row id to look up.
 */
export type Shown = { stored?: boolean; locale?: string; label?: (rowId: number) => string | undefined }

/** Grist's own word for a cell the document's access rules hide from this person. */
const HIDDEN = "CENSORED"

/**
 * Whether a cell is one the document's access rules hide from this person:
 * `["C"]` in the table's own rows (`stored`), Grist's marker in the
 * section's. There, `["C"]` is a list of one choice named "C".
 */
export function isHidden(cell: unknown, stored = false): boolean {
  if (Array.isArray(cell)) return stored && cell.length === 1 && cell[0] === "C"
  if (typeof cell !== "object" || cell === null) return false
  if ((cell as { __censored?: unknown }).__censored === true) return true
  // The plugin API's own object writes itself; a formula's dict, whatever it holds, doesn't.
  const writer = (Object.getPrototypeOf(cell) as object | null)?.toString
  return writer !== undefined && writer !== Object.prototype.toString && String(cell) === HIDDEN
}

/** The cell as the form shows it: a hidden one as Grist's cell does, whatever its column's type (its field is not one to edit: `formState`'s `hidden`). */
export function toForm(field: Field, raw: unknown, shown?: Shown): FormValue {
  if (isHidden(raw, shown?.stored)) return HIDDEN
  if (field.kind === "readonly") return readOnlyText(field, raw, shown)
  const cell = shown?.stored ? fromStored(raw) : raw
  const check = checkGristCell(field.type, cell, { encoded: false })
  if (!check.ok) return display(cell)
  const v = check.value
  switch (field.kind) {
    case "bool":
      return v === true
    case "choiceList":
    case "files":
      return Array.isArray(v) ? v.map(String) : []
    case "date":
      return v instanceof Date ? v.toISOString().slice(0, 10) : ""
    case "datetime":
      return v instanceof Date ? wallClock(v, field.timeZone) : ""
    case "ref":
      return typeof v === "number" && v > 0 ? String(v) : ""
    default:
      return v === null || v === undefined ? "" : typeof v === "string" ? v : display(v)
  }
}

/** A cell that can't be edited (a formula, a list of references, attachments), as a person reads it. */
function readOnlyText(field: Field, v: unknown, shown?: Shown): string {
  const base = field.type.split(":")[0]
  const locale = shown?.locale
  if (base === "Date" || base === "DateTime") {
    // A date column holds seconds in the table's own rows, a `Date` in the section's.
    const date = v instanceof Date ? v : typeof v === "number" ? new Date(v * 1000) : null
    if (date && !Number.isNaN(date.getTime())) return dateText(date, base === "DateTime" ? field.timeZone : null, locale)
  }
  // A number as its column's format writes it; text Grist holds there stays the text it is.
  if (field.number && typeof v === "number") return numberText(v, field.number, locale)
  if (!shown?.stored) {
    // The section's rows give what a reference shows; a number shown comes in an object with it as `rowId`.
    const shownNumber = base === "Ref" && v && typeof v === "object" ? (v as { rowId?: unknown }).rowId : undefined
    return display(typeof shownNumber === "number" ? shownNumber : v)
  }
  // Grist's empty reference is row 0.
  const label = (id: unknown) => (typeof id === "number" ? (id > 0 ? (shown.label?.(id) ?? `#${id}`) : "") : storedText(id, locale))
  if (base === "Ref" && typeof v === "number") return label(v)
  if ((base === "RefList" || base === "Attachments") && Array.isArray(v) && v[0] === "L") return v.slice(1).map(label).filter(Boolean).join(", ")
  return storedText(v, locale)
}

/** A stored cell as text: a list's items, and the values Grist tags in an Any column or for a formula's error. */
function storedText(v: unknown, locale?: string): string {
  if (!Array.isArray(v)) return display(v)
  const [tag, a, b] = v
  switch (tag) {
    case "L":
      return v.slice(1).map((item) => storedText(item, locale)).join(", ")
    case "d":
      if (typeof a === "number") return dateText(new Date(a * 1000), null, locale)
      break
    case "D":
      if (typeof a === "number") return dateText(new Date(a * 1000), typeof b === "string" ? b : "UTC", locale)
      break
    case "R":
      return `${display(a)}[${display(b)}]`
    case "r":
      // Several records, as Grist's cell shows them.
      return `${display(a)}[[${display(b)}]]`
    case "C":
      // Hidden from this person by the document's access rules.
      return HIDDEN
    case "E":
      // As Grist's cell shows a formula's error.
      return a === "ZeroDivisionError" ? "#DIV/0!" : `#${display(a)}`
    case "P":
      // Not computed yet.
      return ""
  }
  return display(v)
}

/** A date as the language writes it: a Date's day as stored, a DateTime on its column's clock. */
function dateText(date: Date, timeZone: string | null, locale?: string): string {
  if (timeZone === null) return date.toLocaleDateString(locale, { timeZone: "UTC", dateStyle: "medium" })
  try {
    return date.toLocaleString(locale, { timeZone, dateStyle: "medium", timeStyle: "short" })
  } catch {
    return date.toLocaleString(locale, { timeZone: "UTC", dateStyle: "medium", timeStyle: "short" })
  }
}

export type Parsed = { ok: true; value: unknown } | { ok: false; error: "notNumber" | "notInteger" }

/** The form's value as the cell to write, encoded for the column's type. */
export function fromForm(field: Field, value: FormValue): Parsed {
  const text = typeof value === "string" ? value.trim() : ""
  let cell: unknown
  switch (field.kind) {
    case "number":
    case "int": {
      if (text === "") {
        cell = null
        break
      }
      const n = Number(text.replace(",", "."))
      if (!Number.isFinite(n)) return { ok: false, error: "notNumber" }
      if (field.kind === "int" && !Number.isInteger(n)) return { ok: false, error: "notInteger" }
      cell = n
      break
    }
    case "bool":
      cell = value === true
      break
    case "date":
    case "datetime": {
      // A date column can hold text ("soon"): not a time, it stays the text it is.
      const time = field.kind === "date" ? Date.UTC(+text.slice(0, 4), +text.slice(5, 7) - 1, +text.slice(8, 10)) : fromWallClock(text, field.timeZone)
      cell = text ? (Number.isFinite(time) ? time / 1000 : text) : null
      break
    }
    case "choiceList":
      cell = Array.isArray(value) && value.length ? value : null
      break
    case "files":
      // Grist's cell without files is empty, not an empty list.
      cell = Array.isArray(value) && value.length ? value.map(Number) : null
      break
    case "ref":
      // Grist's empty reference is row 0.
      cell = text ? Number(text) : 0
      break
    default:
      cell = typeof value === "string" ? value : ""
  }
  return { ok: true, value: encodeGristCell(field.type, cell) }
}

/** Any decoded cell value as one line of text (a stored one: `fromStored` first). */
export function display(value: unknown): string {
  if (value === null || value === undefined) return ""
  if (value instanceof Date) return value.toISOString()
  if (Array.isArray(value)) return value.map(display).join(", ")
  if (typeof value === "object") return JSON.stringify(value)
  return String(value)
}

const same = (a: FormValue, b: FormValue) => JSON.stringify(a) === JSON.stringify(b)
export { same as sameValue }

// Time zones. A DateTime is shown and entered as the clock reads in the column's zone.

function clockParts(t: number, timeZone: string): number[] {
  let fmt: Intl.DateTimeFormat
  try {
    fmt = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    })
  } catch {
    return clockParts(t, "UTC")
  }
  const part = (type: string) => Number(fmt.formatToParts(t).find((p) => p.type === type)?.value)
  return [part("year"), part("month"), part("day"), part("hour"), part("minute")]
}

const pad = (n: number, width = 2) => String(n).padStart(width, "0")

/** `2026-03-29T14:30` as the clock reads in `timeZone` at `date`. */
export function wallClock(date: Date, timeZone: string): string {
  const [y, mo, d, h, mi] = clockParts(date.getTime(), timeZone)
  return `${pad(y!, 4)}-${pad(mo!)}-${pad(d!)}T${pad(h!)}:${pad(mi!)}`
}

/** Milliseconds since the epoch of the moment the clock in `timeZone` reads `text` (`2026-03-29T14:30`). */
export function fromWallClock(text: string, timeZone: string): number {
  const [date = "", time = "00:00"] = text.split("T")
  const [y, mo, d] = date.split("-").map(Number)
  const [h, mi] = time.split(":").map(Number)
  const asUtc = Date.UTC(y!, mo! - 1, d!, h ?? 0, mi ?? 0)
  // Not a date and time: no moment, and no clock to read it on.
  if (!Number.isFinite(asUtc)) return NaN
  const offset = (t: number) => {
    const [py, pmo, pd, ph, pmi] = clockParts(t, timeZone)
    return Date.UTC(py!, pmo! - 1, pd!, ph!, pmi!) - Math.floor(t / 60_000) * 60_000
  }
  const first = asUtc - offset(asUtc)
  // Across a change of offset (summer time), the offset at the result is the one that holds.
  return asUtc - offset(first)
}
