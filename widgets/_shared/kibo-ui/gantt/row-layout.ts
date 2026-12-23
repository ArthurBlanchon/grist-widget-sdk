import type { GanttFeature } from "./index"

/** The features by start date, each on the first sub-row free at its start: overlapping ones stack. */
export function packSubRows(features: readonly GanttFeature[]): { placed: (GanttFeature & { subRow: number })[]; subRows: number } {
  // As numbers: a lane of thousands of tasks compares each with every sub-row.
  const ends: number[] = []
  const placed = [...features]
    .sort((a, b) => a.startAt.getTime() - b.startAt.getTime())
    .map((feature) => {
      const start = feature.startAt.getTime()
      let subRow = 0
      while (subRow < ends.length && ends[subRow]! > start) subRow++
      ends[subRow] = feature.endAt.getTime()
      return { ...feature, subRow }
    })
  return { placed, subRows: Math.max(1, ends.length) }
}
