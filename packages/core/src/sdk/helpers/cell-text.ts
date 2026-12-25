// Making an Intl format costs far more than using it, and a table is
// thousands of cells: one format per language, and per time zone.
const formats = new Map<string, { format(value: number | Date): string }>()

function kept(key: string, make: () => { format(value: number | Date): string }) {
  let format = formats.get(key)
  if (!format) formats.set(key, (format = make()))
  return format
}

/** A Date on its UTC day; a DateTime, which carries its column's `timezone`, as the day and the time its clock reads. */
function dateText(date: Date, locale: string): string {
  if (Number.isNaN(date.getTime())) return ""
  const { timezone } = date as { timezone?: unknown }
  if (typeof timezone !== "string") return kept(`day ${locale}`, () => new Intl.DateTimeFormat(locale, { timeZone: "UTC" })).format(date)
  return kept(`time ${timezone} ${locale}`, () => {
    const parts = { year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" } as const
    try {
      return new Intl.DateTimeFormat(locale, { ...parts, timeZone: timezone })
    } catch {
      // A time zone this browser doesn't know.
      return new Intl.DateTimeFormat(locale, { ...parts, timeZone: "UTC" })
    }
  }).format(date)
}

/** An error, a record or a hidden cell, as Grist's cell shows it, whether the plugin API or `decodeGristValue` decoded it; null for a formula's dict. */
function markerText(value: object): string | null {
  const { __error, type, message, traceback, __ref, tableId, rowId, __censored } = value as Record<string, unknown>
  if (__error === true) {
    if (type === "ZeroDivisionError") return "#DIV/0!"
    if (type === "InvalidTypedValue") return `#Invalid ${String(message)}: ${String(traceback)}`
    return `#${String(type)}`
  }
  // Grist's empty reference is row 0.
  if (__ref === true) return !rowId ? "" : typeof tableId === "string" ? `${tableId}[${String(rowId)}]` : `#${String(rowId)}`
  if (__censored === true) return "CENSORED"
  // The plugin API's own objects write themselves as Grist does; a formula's dict is data, whatever its keys.
  const writer = (Object.getPrototypeOf(value) as object | null)?.toString
  return writer === undefined || writer === Object.prototype.toString ? null : String(value)
}

/** A formula's dict as JSON, what it holds written the same way. */
function dictText(dict: object): string {
  return JSON.stringify(dict, (_key, value: unknown) => (typeof value === "object" && value !== null && !Array.isArray(value) ? (markerText(value) ?? value) : value))
}

/**
 * A decoded cell as text in `locale`: numbers and dates as the language
 * writes them, a list joined with commas, a boolean as a check mark or
 * nothing, an empty cell as "", a formula's error or a cell the access
 * rules hide as Grist shows it, a formula's dict as JSON. A date that
 * carries a `timezone` (a DateTime) is written with its time, on that
 * clock. For a card's line, a merged letter, a search: wherever a cell is
 * read rather than edited.
 */
export function cellText(value: unknown, locale: string): string {
  if (value === null || value === undefined) return ""
  if (value instanceof Date) return dateText(value, locale)
  if (typeof value === "number") return kept(`number ${locale}`, () => new Intl.NumberFormat(locale, { maximumFractionDigits: 10 })).format(value)
  if (typeof value === "boolean") return value ? "✓" : ""
  // Decoded, as the section's rows give it: a first "L" is an item (#133).
  if (Array.isArray(value)) return value.map((v) => cellText(v, locale)).join(", ")
  if (typeof value === "object") return markerText(value) ?? dictText(value)
  return String(value)
}
