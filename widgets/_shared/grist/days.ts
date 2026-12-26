/** Days as a Date column's values, `"2026-01-31"`. */
import { gristCellText, gristDocumentSettings } from "grist-widget-sdk"

/** The day it is on this computer at that moment: the person's own. */
export const dayOf = (date: Date): string => [String(date.getFullYear()).padStart(4, "0"), ...[date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, "0"))].join("-")

/** Today on the document's clock: the day Grist's formulas have. This computer's where Grist doesn't say. */
export function today(): string {
  const { timezone } = gristDocumentSettings() ?? {}
  const value = new Date()
  return timezone ? gristCellText({ kind: "datetime", value, timezone }, { widgetOptions: { dateFormat: "YYYY-MM-DD", timeFormat: "" } }).trim() : dayOf(value)
}
