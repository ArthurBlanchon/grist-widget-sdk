/** The chart's data: rows grouped by their label, each series totalled. */

import { gristCellText, type GristCell } from "grist-widget-sdk"

export type Aggregate = "sum" | "average" | "count"
export const AGGREGATES: readonly Aggregate[] = ["sum", "average", "count"]

export type ChartKind = "bar" | "stacked" | "line" | "area" | "combined" | "pie" | "radar"
export const KINDS: readonly ChartKind[] = ["bar", "stacked", "line", "area", "combined", "pie", "radar"]

/** One point of the chart: a label, and a number per series key (`s0`, `s1`…), null for one that can't be told. */
export type Datum = { label: string } & Record<string, number | string | null>

/** A cell as the category it names: a date and time is its day, on its column's clock. */
const nameOf = (cell: GristCell) => gristCellText(cell, { widgetOptions: { timeFormat: "" } }).trim()

/** Whether a label leaves categories in the order of dates or numbers: one that isn't a value (blank, hidden, an error) doesn't say. */
const inOrder = (cell: GristCell) => !("value" in cell) || cell.kind === "date" || cell.kind === "datetime" || cell.kind === "number"

/** A group's total. What isn't a number (hidden, an error, a text) isn't a zero: without a number beside it, there is no total. */
function totalOf(cells: readonly GristCell[], fn: Aggregate): number | null {
  const numbers = cells.flatMap((cell) => (cell.kind === "number" ? cell.value : []))
  if (fn === "count") return numbers.length
  if (!numbers.length && (cells.length || fn === "average")) return null
  const sum = numbers.reduce((a, b) => a + b, 0)
  return fn === "average" ? sum / numbers.length : sum
}

/** The categories a chart of unordered ones (customers, regions) shows at most: past it, the smallest are one "Other". */
export const MAX_CATEGORIES = 30
/** The points a chart of ordered categories (dates, numbers, a line) shows at most: past it, neighbours are put together. */
export const MAX_POINTS = 120

/** The kinds that draw categories in order, as a line does: their categories are never reordered or left out. */
export const ORDERED_KINDS: readonly ChartKind[] = ["line", "area", "combined"]

/**
 * Rows grouped by label, in order of first appearance; each series is the
 * sum, the average or the count of its numbers in the group. Every row
 * counts, however many categories there are:
 * - ordered categories (`ordered`, or every label a date or a number), past
 *   `MAX_POINTS`, are put together with their neighbours, in order, under
 *   "first – last";
 * - the others, past `MAX_CATEGORIES`, keep the largest (by the first
 *   series' value, sign aside) and put the rest in one `other` category, a
 *   category already named so included.
 * Put-together categories are aggregated from their rows' numbers: an
 * average stays an average of the rows.
 */
export function buildData(
  rows: readonly { label: GristCell; values: readonly GristCell[] }[],
  seriesCount: number,
  fn: Aggregate,
  blank: string,
  other = "Other",
  ordered = false,
): Datum[] {
  const groups = new Map<string, GristCell[][]>()
  let datesOrNumbers = true
  for (const r of rows) {
    const key = nameOf(r.label) || blank
    if (!inOrder(r.label)) datesOrNumbers = false
    let g = groups.get(key)
    if (!g) groups.set(key, (g = Array.from({ length: seriesCount }, () => [])))
    for (let i = 0; i < seriesCount; i++) {
      const cell = r.values[i]
      if (cell && cell.kind !== "empty") g[i]!.push(cell)
    }
  }
  const merged = (list: (readonly [string, GristCell[][]])[]) => Array.from({ length: seriesCount }, (_, i) => list.flatMap(([, g]) => g[i]!))
  let entries: (readonly [string, GristCell[][]])[] = [...groups.entries()]

  if ((ordered || datesOrNumbers) && entries.length > MAX_POINTS) {
    const size = Math.ceil(entries.length / MAX_POINTS)
    const buckets: (readonly [string, GristCell[][]])[] = []
    for (let i = 0; i < entries.length; i += size) {
      const run = entries.slice(i, i + size)
      buckets.push([run.length > 1 ? `${run[0]![0]} – ${run.at(-1)![0]}` : run[0]![0], merged(run)])
    }
    entries = buckets
  } else if (!(ordered || datesOrNumbers) && entries.length > MAX_CATEGORIES) {
    const ranked = entries.filter(([label]) => label !== other).sort(([, a], [, b]) => Math.abs(totalOf(b[0] ?? [], fn) ?? 0) - Math.abs(totalOf(a[0] ?? [], fn) ?? 0))
    const kept = new Set(ranked.slice(0, MAX_CATEGORIES - 1).map(([label]) => label))
    entries = [...entries.filter(([label]) => kept.has(label)), [other, merged(entries.filter(([label]) => !kept.has(label)))]]
  }
  return entries.map(([label, g]) => {
    const d: Datum = { label }
    g.forEach((cells, i) => {
      d[`s${i}`] = totalOf(cells, fn)
    })
    return d
  })
}

export function readSettings(options: Record<string, unknown> | null | undefined): { kind: ChartKind; fn: Aggregate } {
  const kind = KINDS.includes(options?.chart as ChartKind) ? (options!.chart as ChartKind) : "bar"
  const fn = AGGREGATES.includes(options?.aggregate as Aggregate) ? (options!.aggregate as Aggregate) : "sum"
  return { kind, fn }
}
