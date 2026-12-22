/**
 * A decoded cell as text in `locale`: numbers and dates as the language
 * writes them, a list joined with commas, a boolean as a check mark or
 * nothing, an empty cell as "". For a card's line, a merged letter, a
 * search: wherever a cell is read rather than edited.
 */
export function cellText(value: unknown, locale: string): string {
  if (value === null || value === undefined) return ""
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? "" : value.toLocaleDateString(locale, { timeZone: "UTC" })
  if (typeof value === "number") return new Intl.NumberFormat(locale, { maximumFractionDigits: 10 }).format(value)
  if (typeof value === "boolean") return value ? "✓" : ""
  // Decoded, as the section's rows give it: a first "L" is an item (#133).
  if (Array.isArray(value)) return value.map((v) => cellText(v, locale)).join(", ")
  if (typeof value === "object") return JSON.stringify(value)
  return String(value)
}
