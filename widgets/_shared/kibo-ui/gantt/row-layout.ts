import type { GanttFeature } from "./index"

/** A bar on its sub-row; `nextAt` is when the next one there starts. */
export type PlacedFeature = GanttFeature & { subRow: number; nextAt?: Date }

/** The features by start date, each on the first sub-row free on its first day: two that share a day stack. */
export function packSubRows(features: readonly GanttFeature[]): { placed: PlacedFeature[]; subRows: number } {
  // The last bar of each sub-row, its end as a number: a lane of thousands of tasks compares each with every sub-row.
  const last: { bar: PlacedFeature; end: number }[] = []
  const placed = [...features]
    .sort((a, b) => a.startAt.getTime() - b.startAt.getTime())
    .map((feature) => {
      const start = feature.startAt.getTime()
      let subRow = 0
      while (subRow < last.length && last[subRow]!.end >= start) subRow++
      if (last[subRow]) last[subRow]!.bar.nextAt = feature.startAt
      const bar: PlacedFeature = { ...feature, subRow }
      last[subRow] = { bar, end: feature.endAt.getTime() }
      return bar
    })
  return { placed, subRows: Math.max(1, last.length) }
}
