/** Grist dates as the Gantt's calendar days, and back. */

/** A Date column's day (UTC midnight in Grist), as local midnight: the day the person sees. */
const utcDayToLocal = (d: Date) => new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())

/** A Date column's cell as a local calendar day, or null. */
export function calendarDay(value: Date | null | undefined): Date | null {
  return value && !Number.isNaN(value.getTime()) ? utcDayToLocal(value) : null
}

/** A local calendar day as Grist's Date value: that day at UTC midnight. */
export const toGristDay = (d: Date) => new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
