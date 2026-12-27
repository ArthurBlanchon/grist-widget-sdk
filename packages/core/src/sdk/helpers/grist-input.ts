/**
 * What a person types for a cell, read as Grist reads it, and the text to
 * put in a box for a cell's value.
 *
 * Adapted from grist-core 1.7.22 (NumberParse.ts, ValueParser.ts and
 * parseDate.ts in app/common), Copyright Grist Labs Inc., Apache License 2.0:
 * see the package's NOTICE. Changed: rewritten without moment and lodash, only
 * the reading kept, and what Grist would store wrong is refused.
 */

import type { GristDocApi } from "../types"
import { gristUrlParam } from "./url-param"

/** How the document writes numbers: its locale (`"fr-FR"`), and its currency when it names one. `timezone` is its clock, `"Europe/Paris"`. */
export type GristDocumentSettings = { locale: string; currency?: string; timezone?: string }

/** The column text is typed for, as `listColumns()` gives it: its type, and the currency and date format of its settings. */
export type GristInputColumn = { type?: string; widgetOptions?: { currency?: unknown; dateFormat?: unknown } }

/** Why typed text isn't a value of its column. `unsupported`: a reference or a list, which isn't typed. */
export type GristInputIssue = "notNumber" | "notInteger" | "integerOutOfRange" | "notDate" | "dateOutOfRange" | "notBool" | "unsupported"

/** What `parseGristInput` returns: the value (a Date column's is its day, `"2026-03-16"`; a DateTime's a `Date`), or why there is none. */
export type GristInputResult = { ok: true; value: string | number | boolean | Date | null } | { ok: false; issue: GristInputIssue }

let fromDocument: GristDocumentSettings | null = null
let documentZone: string | undefined

/**
 * @internal The settings Grist writes in the widget's address, whatever its
 * access; for a widget saved in the document, which has no address, those read
 * from it. Null before that, and outside Grist.
 */
export function documentSettings(): GristDocumentSettings | null {
  const locale = gristUrlParam("culture")
  if (!locale) return fromDocument
  const currency = gristUrlParam("currency")
  // Grist writes USD for a document that names no currency too: only the document tells which, once read.
  return { locale, currency: currency && currency !== "USD" ? currency : fromDocument?.currency }
}

/** @internal Reads the document's settings, once, where the address doesn't give them all. They stay unknown if Grist refuses. */
export async function readDocumentSettings(docApi: GristDocApi): Promise<void> {
  if (fromDocument || documentSettings()?.currency) return
  try {
    const { documentSettings: cell, timezone } = await docApi.fetchTable("_grist_DocInfo")
    documentZone = (timezone as string[] | undefined)?.[0]
    // As Grist reads them: a document that names no locale is in American English.
    const { locale = "en-US", currency } = JSON.parse((cell as string[])[0] || "{}") as Partial<GristDocumentSettings>
    fromDocument = currency ? { locale, currency } : { locale }
  } catch {
    // Text that depends on the locale is then refused, never guessed.
  }
}

// Numbers

/** The signs a locale writes numbers with. */
type Signs = { decimal: string; group: RegExp; minus: string; percent: string; exponent: string; currency: string; minusLast: boolean; digits: string[] }

// Making an Intl format costs far more than using it, and a table is thousands of cells.
const signs = new Map<string, Signs | null>()
const clocks = new Map<string, Intl.DateTimeFormat>()

/** The currency of each region Grist has a locale for: its code, after the region's when it doesn't start with it. */
const CURRENCIES =
  " ADEUR AED AFN AGXCD ALL AMD ARS ATEUR AUD AWG AZN BAM BDT BEEUR BGN BHD BOB BRL BTN BWP BYR CAD CDF CHF CLP CNY COP CRC CUP CYEUR CZK DEEUR DJF DKK DOP DZD ECUSD EEEUR EGP ERN ESEUR ETB FIEUR FODKK FREUR GBP GEL GHS GLDKK GREUR GTQ HKD HNL HRK HUF IDR IEEUR ILS INR IQD IRR ISK ITEUR JOD JPY KES KGS KHR KRW KWD KZT LAK LBP LICHF LKR LTL LUEUR LVL LYD MAD MEEUR MGA MKD MMK MNT MTEUR MUR MXN MYR NGN NIO NLEUR NOK NPR NZD OMR PAB PEN PHP PKR PLN PRUSD PTEUR PYG QAR RON RSD RUB RWF SAR SCR SDG SEK SGD SIEUR SKEUR SNXOF SOS SSP SVC SYP THB TJS TMT TND TOP TRY TWD TZS UAH UGX USD UYU UZS VEF VND YER ZAR ZMK ZWL "

/**
 * How the document writes numbers and on what clock it lives, for a widget
 * that writes its own: its language and region, its currency, its time zone.
 * Grist's formulas have that day, which may not be this computer's. Null outside Grist, and
 * in a widget saved in the document until its first `listColumns()`, or if it hasn't full access.
 *
 * ```ts
 * const { locale, timezone } = gristDocumentSettings() ?? {}
 * new Intl.DateTimeFormat(locale, { timeZone: timezone, dateStyle: "long" }).format(new Date())
 * ```
 */
export function gristDocumentSettings(): Required<GristDocumentSettings> | null {
  const known = documentSettings()
  const timezone = gristUrlParam("timeZone") || documentZone || "UTC"
  return known && { locale: known.locale, currency: known.currency ?? currencyOf(known.locale), timezone }
}

/** @internal The currency of a locale's region. */
export function currencyOf(locale: string): string {
  const at = CURRENCIES.indexOf(` ${locale.slice(-2).toUpperCase()}`)
  return at < 0 ? "USD" : CURRENCIES.slice(at + 1, CURRENCIES.indexOf(" ", at + 1)).slice(-3)
}

/** The signs of the document's locale, with the column's currency; null without settings, or for a locale this browser doesn't know. */
function signsOf(settings: GristDocumentSettings | null, column: GristInputColumn): Signs | null {
  if (!settings) return null
  const own = column.widgetOptions?.currency
  const currency = (typeof own === "string" && own) || settings.currency || currencyOf(settings.locale)
  const key = `${settings.locale} ${currency}`
  let found = signs.get(key)
  if (found === undefined) signs.set(key, (found = readSigns(settings.locale, currency)))
  return found
}

function readSigns(locale: string, currency: string): Signs | null {
  const parts = (options?: Intl.NumberFormatOptions): Intl.NumberFormatPart[] => {
    try {
      return new Intl.NumberFormat(locale, options).formatToParts(-1234567.5678)
    } catch {
      return []
    }
  }
  // "exponentSeparator" is missing from TypeScript's part types.
  const sign = (list: Intl.NumberFormatPart[], type: string) => list.find((p) => (p.type as string) === type)?.value ?? ""
  const plain = parts()
  if (!plain.length) return null
  const money = parts({ style: "currency", currency, currencyDisplay: "narrowSymbol" })
  const digit = new Intl.NumberFormat(locale)
  const decimal = sign(plain, "decimal")
  return {
    decimal,
    // A few locales group an amount otherwise than a number, one (en-DK, in euros) by its own decimal sign.
    // Two digits are enough after it: India groups by two.
    group: new RegExp(`[${(sign(plain, "group") + sign(money, "group")).replace(decimal, "")}](\\d\\d)`, "g"),
    minus: sign(plain, "minusSign"),
    percent: sign(parts({ style: "percent" }), "percentSign"),
    exponent: sign(parts({ notation: "scientific" }), "exponentSeparator"),
    currency: sign(money, "currency"),
    minusLast: money[money.length - 1]?.type === "minusSign",
    digits: Array.from({ length: 10 }, (_, i) => digit.format(i)),
  }
}

/** Grist's `NumberParse.parse()`. The standard signs (`1234.5e-3`) are read in every locale, but a point that separates thousands. */
function readNumber(text: string, s: Signs | null): number | null {
  let n = text
  let percent = false
  let negative = false
  if (s) {
    const bare = text.replace(s.currency, "")
    n = bare.replace(s.percent, "")
    percent = n !== bare
    // Spaces, and the marks that set the direction of text.
    n = n.replace(/[\s\u200e\u200f\u061c]/g, "")
    negative = n.startsWith("(") && n.endsWith(")")
    if (negative) n = n.slice(1, -1)
    n = n.replace(s.exponent, "e")
    s.digits.forEach((digit, i) => (n = n.split(digit).join(String(i))))
    n = n.replace(s.group, "$1").replace(s.decimal, ".").replace(s.minus, "-").replace(s.minus, "-")
    if (s.minusLast && bare !== text && n.endsWith("-")) n = `-${n.slice(0, -1)}`
  }
  const value = Number(n)
  // Number("") is 0, and Grist stores no infinity.
  if (!n.trim() || !Number.isFinite(value) || (negative && value <= 0)) return null
  return (negative ? -value : value) * (percent ? 0.01 : 1)
}

// Dates: milliseconds since the epoch, a day at midnight UTC.

/** @internal */
export const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"]
const PARTS: Record<string, RegExp> = { YYYY: /\d{4}/y, YY: /\d\d/y, M: /\d\d?/y, MMM: /[a-zA-Z]+/y, MMMM: /[a-zA-Z]+/y, D: /\d\d?/y, Do: /\d\d?(?:st|nd|rd|th)/y, " ": / /y }
/** What Grist reads besides the column's format, in words or the year first: nothing that could swap the day and the month. */
const FORMATS =
  "YYYY M D|MMMM|MMMM D YYYY|MMMM D|D MMMM YYYY|D MMMM|MMMM Do YYYY|MMMM Do|Do MMMM YYYY|Do MMMM|MMM|MMM D YYYY|MMM D|D MMM YYYY|D MMM|MMM Do YYYY|MMM Do|Do MMM YYYY|Do MMM"

/** A day of the calendar, null when there is none (February 30). */
function utcDay(year: number, month: number, day: number): number | null {
  const date = new Date(0)
  date.setUTCFullYear(year, month, day)
  return date.getUTCMonth() === month && date.getUTCDate() === day ? date.getTime() : null
}

/** The day `text` names in one format, null when it isn't in it. What the format leaves out is today's, or the first. */
function dayIn(format: string, text: string): number | null {
  const now = new Date()
  let year: number | undefined
  let month: number | undefined
  let day: number | undefined
  let at = 0
  for (const [part] of format.matchAll(/Do|([a-zA-Z])\1*|[^]/g)) {
    const pattern = PARTS[part]
    if (!pattern) return null
    pattern.lastIndex = at
    const found = pattern.exec(text)?.[0]
    if (!found) return null
    at += found.length
    if (part === "YY") year = +found + (+found > now.getUTCFullYear() - 1990 ? 1900 : 2000)
    else if (part === "YYYY") year = +found
    else if (part === "M") month = +found - 1
    else if (part.startsWith("M")) month = MONTHS.findIndex((m) => (part === "MMM" ? m.slice(0, 3) : m) === found.toLowerCase())
    else if (part.startsWith("D")) day = parseInt(found, 10)
  }
  if (at === 0 || at < text.length) return null
  return utcDay(year ?? now.getUTCFullYear(), month ?? (year === undefined ? now.getUTCMonth() : 0), day ?? 1)
}

/** Grist's `parseDateStrict()`: the column's format, a little loosely, then the ones that can't be mistaken. */
function readDay(text: string, dateFormat: string): number | null {
  // The browser's date box: it accepts a year of five or six digits.
  const iso = /^(\d{4}|[1-9]\d{4,5})-(\d\d)-(\d\d)$/.exec(text)
  if (iso) return utcDay(+iso[1]!, +iso[2]! - 1, +iso[3]!)
  const spaced = (s: string) => s.replace(/[\W_]+/g, " ").trim()
  let format = spaced(dateFormat.replace(/MM+/g, (m) => (m === "MM" ? "M" : m)).replace(/DD+/g, (d) => (d === "DD" ? "D" : d)))
  if (/M/.test(format) && /D/.test(format) && !/Y/.test(format)) format += " YYYY"
  // Fewer parts typed than the format has: this year's, then this month's.
  const parts = (s: string) => s.match(/Y+|M+o?|D+o?|[a-zA-Z0-9]+/gi)?.length ?? 0
  for (const left of [/Y+/, /M+/]) if (parts(format) > parts(text)) format = format.replace(left, " ").trim()
  const otherYear = format.replace(/Y{2,4}/, (y) => (y === "YY" ? "YYYY" : y === "YYYY" ? "YY" : y))
  for (const f of [format, otherYear, format.replace(/MMM+/, "M"), otherYear.replace(/MMM+/, "M"), ...FORMATS.split("|")]) {
    const day = dayIn(f, spaced(text))
    if (day !== null) return day
  }
  return null
}

/** @internal How far the clock of a time zone is from UTC at an instant; UTC for a zone this browser doesn't know. */
export function offsetAt(t: number, timeZone: string): number {
  let clock = clocks.get(timeZone)
  if (!clock) {
    const make = (zone: string) =>
      new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" })
    try {
      clock = make(timeZone)
    } catch {
      clock = make("UTC")
    }
    clocks.set(timeZone, clock)
  }
  // Grist's clocks don't change after 2037. Before the year 1000 they are as they were then, and Intl writes a year with no era.
  const at = Math.floor(Math.min(Math.max(t, -3e13), Date.UTC(2037, 11, 31)) / 1000) * 1000
  const [mo, d, y, h, mi, s] = clock.formatToParts(at).flatMap((p) => (p.type === "literal" ? [] : [+p.value]))
  return Date.UTC(y!, mo! - 1, d!, h!, mi!, s!) - at
}

/** The instant a zone's clock reads `wall`: the first of the two when the clock goes back, an hour later when it skips it, as Grist does. */
function fromClock(wall: number, timeZone: string): number {
  const day = 86_400_000
  const before = offsetAt(wall - day, timeZone)
  const after = offsetAt(wall + day, timeZone)
  return offsetAt(wall - before, timeZone) !== before && offsetAt(wall - after, timeZone) === after ? wall - after : wall - before
}

/** Grist's `parseDateTime()`, with a day alone at midnight and the seconds' fraction a cell can hold. */
function readTime(text: string, dateFormat: string, timeZone: string): number | null {
  const only = readDay(text, dateFormat)
  if (only !== null) return fromClock(only, timeZone)
  const utc = /[^a-zA-Z](?:UTC?|GMT|Z)$/i.exec(text)
  const shift = utc ? null : /([+-])(\d\d?)(?::?(\d\d))?$/.exec(text)
  const local = utc ? text.slice(0, utc.index + 1) : shift ? text.slice(0, shift.index) : text
  const time = /(?:^|\s|T)(?:(\d\d?)(?::(\d\d?)(?::(\d\d?(?:\.\d{1,3})?))?)?|(\d\d?)(\d\d))\s*([ap]m?)?$/i.exec(local.trim())
  const day = time && readDay(local.trim().slice(0, time.index).trim(), dateFormat)
  if (!time || day === null) return null
  let h = +(time[1] ?? time[4]!)
  const mi = +(time[2] ?? time[5] ?? 0)
  const s = +(time[3] ?? 0)
  const half = time[6]?.[0]!.toLowerCase()
  if (half === "p" && h > 0 && h < 12) h += 12
  else if (half === "a" && h === 12) h = 0
  if (h > 23 || mi > 59 || s >= 60) return null
  const wall = day! + ((h * 60 + mi) * 60 + s) * 1000
  if (utc) return wall
  return shift ? wall - (shift[1] === "-" ? -1 : 1) * (+shift[2]! * 60 + +(shift[3] ?? 0)) * 60_000 : fromClock(wall, timeZone)
}

/** @internal Whether Grist's formulas can read a date, in milliseconds: Python has none before the year 1 or after 9999, but Grist stores it. */
export const isGristDate = (t: number): boolean => t >= -62135596800000 && t < 253402300800000

/** @internal Whether an Int column holds a number as a number: past 32 bits Grist stores it as text. */
export const isGristInt = (n: number): boolean => n === (n | 0)

/** A column's type and time zone (`"DateTime:Europe/Paris"`). */
function typeOf(column: GristInputColumn): [base: string, timeZone: string] {
  const [base, timeZone] = (column.type ?? "Any").split(":")
  return [base!, timeZone || "UTC"]
}

const read = (value: string | number | boolean | Date | null): GristInputResult => ({ ok: true, value })
const refused = (issue: GristInputIssue): GristInputResult => ({ ok: false, issue })

/**
 * Text a person typed for a column, read as Grist's own cell would read it:
 * the value to write, or why it isn't one. In an English document `"1,234"`
 * is 1234, in a French one 1.234; `"$1,234"`, `"26%"` and `"(12)"` are
 * numbers; a date is read in the column's format and is its day
 * (`"2026-03-16"`), a date and time on its time zone's clock and is a `Date`.
 *
 * Refused, where Grist stores a cell that is wrong or that its formulas
 * can't read: a decimal in an Int column, an integer past 32 bits, a date
 * before the year 1 or after 9999. A Text, Choice or Any column takes the
 * text as it is; nothing typed is an empty cell.
 *
 * `settings` is the document's own, which Grist gives the widget. Unknown
 * (`null`, or outside Grist), only a number as code writes it is read
 * (`1234.5`): a separator is refused, never guessed.
 */
export function parseGristInput(column: GristInputColumn, text: string, settings: GristDocumentSettings | null = documentSettings()): GristInputResult {
  const [base, timeZone] = typeOf(column)
  const typed = text.trim()
  switch (base) {
    case "Any":
    case "Text":
    case "Choice":
      return read(text)
    case "Bool":
      if (/^(true|yes|1)$/i.test(typed)) return read(true)
      return /^(false|no|0|)$/i.test(typed) ? read(false) : refused("notBool")
    case "Numeric":
    case "Int": {
      if (!typed) return read(null)
      const n = readNumber(text, signsOf(settings, column))
      if (n === null) return refused("notNumber")
      if (base === "Numeric") return read(n)
      if (!Number.isInteger(n)) return refused("notInteger")
      return isGristInt(n) ? read(n) : refused("integerOutOfRange")
    }
    case "Date":
    case "DateTime": {
      if (!typed) return read(null)
      const own = column.widgetOptions?.dateFormat
      const format = (typeof own === "string" && own) || "YYYY-MM-DD"
      const day = base === "Date"
      // Nine or ten digits are a time in seconds.
      const t = /^[1-9]\d{8,9}$/.test(typed) ? +typed * 1000 : day ? readDay(typed, format) : readTime(typed, format, timeZone)
      if (t === null) return refused("notDate")
      if (!isGristDate(t) || (!day && !isGristDate(t + offsetAt(t, timeZone)))) return refused("dateOutOfRange")
      return read(day ? new Date(t).toISOString().slice(0, 10) : new Date(t))
    }
    default:
      return refused("unsupported")
  }
}

/**
 * A cell's value as the text to put in a box, which `parseGristInput` reads
 * back as the same value: a number in the document's locale, without
 * thousands separators, a percentage or a currency, as Grist's own cell
 * opens it; a date as the browser's date boxes take it (`2026-03-16`,
 * `2026-03-16T14:30` on the column's clock). `value` is a cell's
 * `value`, or one `parseGristInput` read. A list isn't for a box. For a cell
 * without a value, `gristCellText` says what it shows.
 */
export function gristInputText(column: GristInputColumn, value: unknown, settings: GristDocumentSettings | null = documentSettings()): string {
  if (value === null || value === undefined) return ""
  const [base, timeZone] = typeOf(column)
  if ((base === "Date" || base === "DateTime") && (typeof value === "number" || value instanceof Date)) {
    const t = Math.round(typeof value === "number" ? value * 1000 : value.getTime())
    // Past what a browser's date holds: no text for it.
    if (!(Math.abs(t) < 8.6e15)) return ""
    // A year past 9999 is written "+012026".
    const [day, time] = new Date(base === "Date" ? t : t + offsetAt(t, timeZone)).toISOString().replace(/^\+0*/, "").split("T")
    return base === "Date" ? day! : `${day}T${time!.replace(/(:00)?\.000Z$|Z$/, "")}`
  }
  if (typeof value === "number" && (base === "Numeric" || base === "Int")) return String(value).replace(".", signsOf(settings, column)?.decimal ?? ".")
  return String(value)
}
