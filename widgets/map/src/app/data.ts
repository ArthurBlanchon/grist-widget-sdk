import { gristCellText, type GristCell } from "grist-widget-sdk"

import { mergeCountryCounts, normalizeCountryCode, type CountryCounts } from "./countries-geojson"

export type Point = { id: number; lon: number; lat: number; label: string; category: string }

const text = (cell: GristCell | undefined) => (cell ? gristCellText(cell).trim() : "")

/** A latitude or longitude within its range, or null. */
function coordinate(cell: GristCell | undefined, limit: number): number | null {
  return cell?.kind === "number" && Math.abs(cell.value) <= limit ? cell.value : null
}

type Row = { id: number; cells: { [name in "Latitude" | "Longitude" | "Label" | "Category" | "Country" | "Value"]?: GristCell } }

/** The rows with valid coordinates, as points; the others are counted as skipped. */
export function pointsOf(rows: readonly Row[]): { points: Point[]; skipped: number } {
  const points: Point[] = []
  let skipped = 0
  for (const { id, cells: r } of rows) {
    const lat = coordinate(r.Latitude, 90)
    const lon = coordinate(r.Longitude, 180)
    if (lat === null || lon === null) {
      skipped++
      continue
    }
    points.push({ id, lat, lon, label: text(r.Label) || `#${id}`, category: text(r.Category) })
  }
  return { points, skipped }
}

/** Each country's total: the Value column's sum, a cell that isn't a number left out, or a count of rows without one. */
export function countsOf(rows: readonly Row[], hasValue: boolean): CountryCounts {
  return mergeCountryCounts(
    rows.flatMap(({ cells: { Country, Value } }) => {
      const code = normalizeCountryCode(text(Country))
      if (!code) return []
      if (!hasValue) return [{ code, count: 1 }]
      return Value?.kind === "number" || Value?.kind === "empty" ? [{ code, count: Value.kind === "number" ? Value.value : 0 }] : []
    }),
  )
}

/** A category's points; `other` for the categories past the palette's colours, put together. */
export type Category = { name: string; other: boolean; points: Point[] }

/**
 * Points by category, in order of first appearance. With more categories
 * than `colours`, the `colours` with the most points keep their own colour
 * and the rest are one group, last: no two categories share a colour, and
 * a legend and a layer per category stay readable and quick.
 */
export function byCategory(points: readonly Point[], colours: number): Category[] {
  const groups = new Map<string, Point[]>()
  for (const p of points) {
    const list = groups.get(p.category)
    if (list) list.push(p)
    else groups.set(p.category, [p])
  }
  const all = [...groups].map(([name, list]) => ({ name, other: false, points: list }))
  if (all.length <= colours) return all
  const kept = new Set([...all].sort((a, b) => b.points.length - a.points.length).slice(0, colours))
  const rest = all.filter((c) => !kept.has(c)).flatMap((c) => c.points)
  return [...all.filter((c) => kept.has(c)), { name: "", other: true, points: rest }]
}
