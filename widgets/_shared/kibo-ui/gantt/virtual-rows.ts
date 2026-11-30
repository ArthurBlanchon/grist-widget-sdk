/**
 * Which rows of the Gantt to draw: only those in view, and a margin around
 * them, so a chart of thousands of tasks keeps a small DOM. The sidebar and
 * the timeline draw the same slice, above and below it a spacer of the
 * height of the rows left out, so the chart keeps its height and its
 * scrollbar.
 */

/** A row of the chart, in rows of the timeline (`units`), after a gap between groups when `gapBefore`. */
export type GanttVirtualRow = { key: string; units: number; gapBefore?: boolean }

/** Height in pixels of the gap before a group (the `space-y-4` the chart's groups had). */
export const GROUP_GAP_PX = 16

/** Pixels drawn beyond the view, above and below, so a quick scroll doesn't show an empty band. */
export const OVERSCAN_PX = 600

/** The rows' tops and the chart's total height, in pixels. */
export function rowOffsets(rows: readonly GanttVirtualRow[], rowHeight: number): { tops: number[]; total: number } {
  const tops: number[] = []
  let y = 0
  for (const row of rows) {
    if (row.gapBefore) y += GROUP_GAP_PX
    tops.push(y)
    y += row.units * rowHeight
  }
  return { tops, total: y }
}

/**
 * The rows to draw for a view from `top` to `bottom` (pixels from the first
 * row): `[start, end)`, and the heights of the spacers before and after.
 * The gap before a row is part of the row. One more row is drawn at each end
 * of the view, so Tab always finds the next row in the DOM, even after a row
 * taller than the view.
 */
export function visibleRows(
  rows: readonly GanttVirtualRow[],
  rowHeight: number,
  top: number,
  bottom: number,
  offsets: { tops: number[]; total: number } = rowOffsets(rows, rowHeight),
): { start: number; end: number; before: number; after: number } {
  const { tops, total } = offsets
  const rowTop = (i: number) => tops[i]! - (rows[i]!.gapBefore ? GROUP_GAP_PX : 0)
  const rowBottom = (i: number) => tops[i]! + rows[i]!.units * rowHeight
  // The first row ending below `top`, then every row starting above `bottom`.
  let lo = 0
  let hi = rows.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (rowBottom(mid) <= top) lo = mid + 1
    else hi = mid
  }
  let end = lo
  while (end < rows.length && rowTop(end) < bottom) end++
  const start = Math.max(0, lo - 1)
  end = Math.min(rows.length, end + 1)
  const before = start < rows.length ? rowTop(start) : total
  const after = end < rows.length ? total - rowTop(end) : 0
  return { start, end, before, after }
}
