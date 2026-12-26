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
const hasOrder = (cell: GristCell) => !("value" in cell) || cell.kind === "date" || cell.kind === "datetime" || cell.kind === "number"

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
/** The slices a pie shows at most: the theme's five chart colours, and grey. */
export const MAX_SLICES = 6
/** The points a chart of ordered categories (dates, numbers, a line) shows at most: past it, neighbours are put together. */
export const MAX_POINTS = 120

/**
 * Rows grouped by label, in order of first appearance; each series is the
 * sum, the average or the count of its numbers in the group. Every row
 * counts, however many categories there are:
 * - ordered categories (`ordered`, a line's, or every label a date or a
 *   number), past `MAX_POINTS`, are put together with their neighbours, in
 *   order, under "first – last";
 * - the others, and a pie's always, past `MAX_CATEGORIES` (`MAX_SLICES`),
 *   keep the largest (by the first series' value, sign aside) and put the
 *   rest in one "Other" category, a category already named so included;
 * - a pie's negative totals, which are no part of a whole, are one last
 *   category.
 * Put-together categories are aggregated from their rows' numbers: an
 * average stays an average of the rows. `name` gives the widget's words.
 */
export function buildData(
  rows: readonly { label: GristCell; values: readonly GristCell[] }[],
  seriesCount: number,
  fn: Aggregate,
  name: (key: "blank" | "other" | "negative") => string,
  kind: ChartKind = "bar",
  ordered = false,
): Datum[] {
  const pie = kind === "pie"
  const max = pie ? MAX_SLICES : MAX_CATEGORIES
  const other = name("other")
  const groups = new Map<string, GristCell[][]>()
  let datesOrNumbers = true
  for (const r of rows) {
    const key = nameOf(r.label) || name("blank")
    if (!hasOrder(r.label)) datesOrNumbers = false
    let g = groups.get(key)
    if (!g) groups.set(key, (g = Array.from({ length: seriesCount }, () => [])))
    for (let i = 0; i < seriesCount; i++) {
      const cell = r.values[i]
      if (cell && cell.kind !== "empty") g[i]!.push(cell)
    }
  }
  const merged = (list: (readonly [string, GristCell[][]])[]) => Array.from({ length: seriesCount }, (_, i) => list.flatMap(([, g]) => g[i]!))
  const first = ([, g]: readonly [string, GristCell[][]]) => totalOf(g[0] ?? [], fn) ?? 0
  let entries: (readonly [string, GristCell[][]])[] = [...groups.entries()]
  const negative = pie ? entries.filter((entry) => first(entry) < 0) : []
  if (negative.length) entries = entries.filter((entry) => first(entry) >= 0)
  const inOrder = !pie && (ordered || datesOrNumbers || kind === "line" || kind === "area" || kind === "combined")

  if (inOrder && entries.length > MAX_POINTS) {
    const size = Math.ceil(entries.length / MAX_POINTS)
    const buckets: (readonly [string, GristCell[][]])[] = []
    for (let i = 0; i < entries.length; i += size) {
      const run = entries.slice(i, i + size)
      buckets.push([run.length > 1 ? `${run[0]![0]} – ${run.at(-1)![0]}` : run[0]![0], merged(run)])
    }
    entries = buckets
  } else if (!inOrder && entries.length > max) {
    const ranked = entries.filter(([label]) => label !== other).sort((a, b) => Math.abs(first(b)) - Math.abs(first(a)))
    const kept = new Set(ranked.slice(0, max - 1).map(([label]) => label))
    entries = [...entries.filter(([label]) => kept.has(label)), [other, merged(entries.filter(([label]) => !kept.has(label)))]]
  }
  if (negative.length) entries.push([name("negative"), merged(negative)])
  return entries.map(([label, g]) => {
    const d: Datum = { label }
    g.forEach((cells, i) => {
      d[`s${i}`] = totalOf(cells, fn)
    })
    return d
  })
}

/** The theme's chart colours, in their order: a series' colour. */
export const chartColour = (i: number) => `var(--chart-${(i % 5) + 1})`
/** A slice's colour: each of the five once, then grey, which "Other" has whenever there is one. */
export const sliceColour = (i: number) => (i < MAX_SLICES - 1 ? chartColour(i) : "var(--muted-foreground)")
