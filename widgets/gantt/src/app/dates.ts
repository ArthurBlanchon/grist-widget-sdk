/** Grist dates as the Gantt's calendar days, and back. */

/** A Date column's day, "2026-03-02", as local midnight: the day the person sees. */
export function calendarDay(day: string): Date {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number]
  const local = new Date(year, month - 1, date)
  // To a `Date`, the year 26 is 1926.
  local.setFullYear(year)
  return local
}

/** A local calendar day as a Date column's. */
export const toGristDay = (d: Date) =>
  [String(d.getFullYear()).padStart(4, "0"), ...[d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0"))].join("-")
