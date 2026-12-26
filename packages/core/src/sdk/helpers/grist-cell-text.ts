/**
 * A cell's text, as Grist's grid writes it.
 *
 * Adapted from grist-core 1.7.22 (ValueFormatter.ts, NumberFormat.ts and
 * csvFormat.ts in app/common), Copyright Grist Labs Inc., Apache License 2.0:
 * see the package's NOTICE. Changed: rewritten for the SDK's own cells,
 * without moment and lodash.
 */

import { chromeWords, formatChrome } from "../chrome-messages"
import { readGristCell, type GristCell } from "./grist-cell"
import { currencyOf, documentSettings, MONTHS, offsetAt, type GristDocumentSettings } from "./grist-input"

/** How a column writes its cells, as `listColumns()` gives it: its type and settings and, for a reference, those of the column it shows. */
export type GristTextColumn = { type?: string; widgetOptions?: Record<string, unknown>; shows?: GristTextColumn }

/** A list's items on one line, as Grist writes them: quoted when they hold a comma, a quote or a line break. */
const onOneLine = (texts: string[]): string => texts.map((t) => (/[,\r\n"]|^\s|\s$/.test(t) ? `"${t.replace(/"/g, '""')}"` : t)).join(", ")

/** A list that Grist writes as JSON: one of its items is a list or a dict. */
const isNested = (cells: GristCell[]): boolean => cells.some((c) => c.kind === "list" || c.kind === "dict")

/** @internal A cell as Grist writes it in a column of no particular type; `inside` a list or a dict, as JSON. */
export function plainText(cell: GristCell, inside = false): string {
  switch (cell.kind) {
    case "text":
      return inside ? JSON.stringify(cell.value) : cell.value
    case "number":
    case "bool":
    case "date":
      return String(cell.value)
    case "datetime": {
      if (inside) return cell.value.toISOString()
      const offset = offsetAt(cell.value.getTime(), cell.timezone)
      const [day, time] = new Date(cell.value.getTime() + offset).toISOString().split("T")
      const shift = new Date(Math.abs(offset)).toISOString().slice(11, 16)
      return `${day} ${time!.slice(0, 8)}${offset < 0 ? "-" : "+"}${shift}`
    }
    case "list":
      return inside || isNested(cell.value) ? `[${cell.value.map((c) => plainText(c, true)).join(", ")}]` : onOneLine(cell.value.map((c) => plainText(c)))
    case "dict":
      return `{${Object.keys(cell.value)
        .sort()
        .map((key) => `${JSON.stringify(key)}: ${plainText(cell.value[key]!, true)}`)
        .join(", ")}}`
    case "ref":
      return `${cell.table}[${cell.value}]`
    case "refs":
      return `${cell.table}[[${cell.value.join()}]]`
    case "empty":
      return inside ? "null" : ""
    case "hidden":
      return "CENSORED"
    case "misfit":
      return cell.text
    case "error":
      return cell.name === "ZeroDivisionError" ? "#DIV/0!" : cell.name === "InvalidTypedValue" ? `#Invalid ${cell.message}` : `#${cell.name}`
    case "pending":
      return "Loading..."
  }
}

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]

/** Making an Intl format costs far more than using it, and a table is thousands of cells. */
const formats = new Map<string, Intl.NumberFormat>()
const clocks = new Map<string, Intl.DateTimeFormat[]>()

/** A time zone's short name, "EST": each kind of English has names for its own part of the world. "GMT+9" where none has. */
function zoneName(t: number, timeZone: string): string {
  let named = clocks.get(timeZone)
  if (!named) {
    try {
      named = ["en-US", "en-GB", "en-AU", "en-IN"].map((locale) => new Intl.DateTimeFormat(locale, { timeZone, timeZoneName: "short" }))
    } catch {
      named = []
    }
    clocks.set(timeZone, named)
  }
  const names = named.map((clock) => clock.formatToParts(t).find((part) => part.type === "timeZoneName")!.value)
  return names.find((name) => !/^GMT[+-]/.test(name)) ?? names[0] ?? timeZone
}

const capital = (word: string) => word[0]!.toUpperCase() + word.slice(1)

/** A date in one of Grist's formats (moment's: "DD MMM YYYY", "h:mma"). `t`: the instant, `shift`: how far its clock is from UTC. */
function inFormat(format: string, t: number, shift: number, timezone: string): string {
  const d = new Date(t + shift)
  const [year, month, day, hour] = [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours()]
  const pad = (n: number, length = 2) => String(n).padStart(length, "0")
  const ordinal = (n: number) => `${n}${(n % 100 > 10 && n % 100 < 14 ? "" : ["", "st", "nd", "rd"][n % 10]) || "th"}`
  // An ISO week is its Thursday's: the year it counts in, and its number there.
  const weekday = d.getUTCDay() || 7
  const thursday = new Date(d.getTime() + (4 - weekday) * 86_400_000)
  const dayOfYear = (date: Date) => (date.getTime() - new Date(date).setUTCMonth(0, 1)) / 86_400_000 + 1
  const week = () => Math.ceil(dayOfYear(thursday) / 7)
  const offset = (separator: string) => `${shift < 0 ? "-" : "+"}${pad(Math.trunc(Math.abs(shift) / 3_600_000))}${separator}${pad(Math.trunc(Math.abs(shift) / 60_000) % 60)}`
  const parts: Record<string, () => string | number> = {
    YYYY: () => pad(year, 4),
    YY: () => pad(year % 100),
    Y: () => pad(year, 4),
    Q: () => Math.floor(month / 3) + 1,
    MMMM: () => capital(MONTHS[month]!),
    MMM: () => capital(MONTHS[month]!).slice(0, 3),
    MM: () => pad(month + 1),
    M: () => month + 1,
    DD: () => pad(day),
    Do: () => ordinal(day),
    D: () => day,
    DDDD: () => pad(dayOfYear(d), 3),
    DDD: () => dayOfYear(d),
    GGGG: () => pad(thursday.getUTCFullYear(), 4),
    GG: () => pad(thursday.getUTCFullYear() % 100),
    WW: () => pad(week()),
    W: week,
    E: () => weekday,
    dddd: () => DAYS[d.getUTCDay()]!,
    ddd: () => DAYS[d.getUTCDay()]!.slice(0, 3),
    dd: () => DAYS[d.getUTCDay()]!.slice(0, 2),
    d: () => d.getUTCDay(),
    e: () => d.getUTCDay(),
    HH: () => pad(hour),
    H: () => hour,
    hh: () => pad(hour % 12 || 12),
    h: () => hour % 12 || 12,
    mm: () => pad(d.getUTCMinutes()),
    m: () => d.getUTCMinutes(),
    ss: () => pad(d.getUTCSeconds()),
    s: () => d.getUTCSeconds(),
    SSS: () => pad(d.getUTCMilliseconds(), 3),
    A: () => (hour < 12 ? "AM" : "PM"),
    a: () => (hour < 12 ? "am" : "pm"),
    ZZ: () => offset(""),
    Z: () => offset(":"),
    z: () => zoneName(t, timezone),
  }
  // A token that isn't here, "wo" or "LL", is left as it is typed.
  return format.replace(/\[([^[\]]*)\]|[DMQWdw]o|DDDo|([a-zA-Z])\2*/g, (part, literal?: string) => literal ?? String(parts[part]?.() ?? part))
}

/** Grist's `buildNumberFormat()`: how a column's settings write a number, in the document's locale. */
function numberFormat({ type, widgetOptions = {} }: GristTextColumn, settings: GristDocumentSettings | null): Intl.NumberFormat {
  const { numMode, currency, maxDecimals, decimals = type === "Int" ? 0 : undefined } = widgetOptions
  const locale = settings?.locale ?? "en-US"
  const key = [locale, settings?.currency, numMode, currency, decimals, maxDecimals].join("|")
  let format = formats.get(key)
  if (!format) {
    const options: Intl.NumberFormatOptions =
      numMode === "currency"
        ? { style: "currency", currency: (typeof currency === "string" && currency) || settings?.currency || currencyOf(locale), currencyDisplay: "narrowSymbol" }
        : numMode === "percent"
          ? { style: "percent" }
          : numMode === "scientific"
            ? { notation: "scientific" }
            : { useGrouping: numMode === "decimal" }
    const digits = (n: number, least = 0) => Math.min(Math.max(n, least), 20)
    if (typeof decimals === "number") options.minimumFractionDigits = digits(decimals)
    const least = new Intl.NumberFormat(locale, options).resolvedOptions().minimumFractionDigits
    if (typeof maxDecimals === "number") options.maximumFractionDigits = digits(maxDecimals, least)
    else if (!numMode) options.maximumFractionDigits = digits(10, least)
    formats.set(key, (format = new Intl.NumberFormat(locale, options)))
  }
  return format
}

function numberText(value: number, column: GristTextColumn, settings: GristDocumentSettings | null): string {
  let format: Intl.NumberFormat
  try {
    format = numberFormat(column, settings)
  } catch {
    // A locale or a currency this browser doesn't know.
    return String(value)
  }
  if (column.widgetOptions?.numSign !== "parens") return format.format(value)
  // Grist sets a positive number between spaces, under the ones in parentheses.
  return value >= 0 ? ` ${format.format(value)} ` : `(${format.format(-value)})`
}

/**
 * Whether references show nothing but themselves. A Grist from 1.7.12 sends a
 * row's bare id for a column that shows nothing, and for one that shows a
 * number which is that id: only the column says which.
 */
const showThemselves = (ids: number[], shown: GristCell[], column: GristTextColumn): boolean =>
  !!column.type && !column.shows && shown.length === ids.length && shown.every((cell, i) => cell.kind === "number" && cell.value === ids[i])

/** A reference whose column shows nothing for its row. */
const orBlank = (text: string) => (text.trim() ? text : "[Blank]")

/**
 * A cell as Grist's grid writes it, for a card, a list, a search, a letter.
 *
 * `column` says how its column writes numbers and dates (`listColumns()` gives
 * it). Without it, as a column with no format chosen does: `1234.5`, or
 * `1234,5` in a French document; `2026-01-05`; `2026-01-05 2:30pm` on its own
 * clock. A reference is what its column shows for the row, `People[2]` when it
 * shows nothing: without `column`, a widget may read `2`. Attachments, which the grid draws, are
 * `2 files`, in the widget's language. A hidden cell is `CENSORED`, an error
 * `#ValueError`, an empty cell nothing.
 *
 * `settings` is the document's own, which Grist gives the widget.
 *
 * ```ts
 * gristCellText({ kind: "date", value: "2026-01-05" }) // "2026-01-05"
 * gristCellText(cell, { type: "Date", widgetOptions: { dateFormat: "DD/MM/YYYY" } }) // "05/01/2026"
 * ```
 */
export function gristCellText(cell: GristCell, column: GristTextColumn = {}, settings?: GristDocumentSettings | null): string {
  const { dateFormat, timeFormat } = column.widgetOptions ?? {}
  const day = typeof dateFormat === "string" && dateFormat ? dateFormat : "YYYY-MM-DD"
  // In an Any column Grist writes a value as it comes.
  const any = column.type === "Any"
  switch (cell.kind) {
    case "number":
      // Only a number needs the settings, and to look for them has a cost.
      return any ? plainText(cell) : numberText(cell.value, column, settings === undefined ? documentSettings() : settings)
    case "date":
      return any ? plainText(cell) : inFormat(day, Date.parse(`${cell.value}T00:00:00Z`), 0, "UTC")
    case "datetime": {
      if (any) return plainText(cell)
      const t = cell.value.getTime()
      return inFormat(`${day} ${typeof timeFormat === "string" ? timeFormat : "h:mma"}`, t, offsetAt(t, cell.timezone), cell.timezone)
    }
    case "list": {
      // A Grist before 1.7.12 sends a list of references that shows nothing, or of files, as one of numbers.
      const refs = /^(RefList|Attachments)/.test(column.type ?? "") && !column.shows ? readGristCell(cell, column.type) : cell
      return refs.kind === "refs" ? gristCellText(refs, column, settings) : plainText(cell)
    }
    case "ref": {
      const { shown } = cell
      return shown && !showThemselves([cell.value], [shown], column) ? orBlank(gristCellText(shown, column.shows, settings)) : plainText(cell)
    }
    case "refs": {
      // Before what it shows, which a widget reads only when something looks at it.
      if (any) return plainText(cell)
      const { shown, value } = cell
      if (shown && !showThemselves(value, shown, column)) return isNested(shown) ? plainText({ kind: "list", value: shown }) : onOneLine(shown.map((one) => orBlank(gristCellText(one, column.shows, settings))))
      if (cell.table === "_grist_Attachments") return formatChrome(chromeWords()[value.length > 1 ? "fileMany" : "fileOne"], { n: value.length })
      // A type a widget declares, "RefList", doesn't name the table; its column's does.
      const table = cell.table || (/^RefList:(\w+)/.exec(column.type ?? "")?.[1] ?? "")
      return onOneLine(value.map((id) => `${table}[${id}]`))
    }
  }
  return plainText(cell)
}
