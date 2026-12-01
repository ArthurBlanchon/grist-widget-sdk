import { describe, expect, it } from "vitest"

import { GROUP_GAP_PX, rowOffsets, visibleRows, type GanttVirtualRow } from "./virtual-rows"

// A group's name, then three sequences (the second two rows high); then a second group.
const ROWS: GanttVirtualRow[] = [
  { key: "g1", units: 1 },
  { key: "a", units: 1 },
  { key: "b", units: 2 },
  { key: "c", units: 1 },
  { key: "g2", units: 1, gapBefore: true },
  { key: "d", units: 1 },
]
const H = 36

describe("the Gantt's rows in view", () => {
  it("adds the gap before a group to the chart's height", () => {
    expect(rowOffsets(ROWS, H)).toEqual({ tops: [0, 36, 72, 144, 180 + GROUP_GAP_PX, 216 + GROUP_GAP_PX], total: 252 + GROUP_GAP_PX })
  })

  it("draws the rows the view crosses and one more at each end, with spacers of the others' height", () => {
    // From the middle of b to the middle of c: a to g2 drawn.
    expect(visibleRows(ROWS, H, 100, 160)).toEqual({ start: 1, end: 5, before: 36, after: 36 })
    // The group after a gap starts at its gap: c to d drawn.
    expect(visibleRows(ROWS, H, 185, 200)).toEqual({ start: 3, end: 6, before: 144, after: 0 })
  })

  it("draws the row after a row taller than the view, so Tab finds it", () => {
    const tall: GanttVirtualRow[] = [{ key: "tall", units: 100 }, { key: "next", units: 1 }]
    expect(visibleRows(tall, H, 0, 600)).toEqual({ start: 0, end: 2, before: 0, after: 0 })
  })

  it("draws every row for a view larger than the chart, and only the last past its end", () => {
    expect(visibleRows(ROWS, H, -600, 10_000)).toEqual({ start: 0, end: 6, before: 0, after: 0 })
    expect(visibleRows(ROWS, H, 10_000, 11_000)).toEqual({ start: 5, end: 6, before: 216 + GROUP_GAP_PX, after: 0 })
    expect(visibleRows([], H, 0, 600)).toEqual({ start: 0, end: 0, before: 0, after: 0 })
  })

  it("takes the offsets already computed", () => {
    expect(visibleRows(ROWS, H, 100, 160, rowOffsets(ROWS, H))).toEqual(visibleRows(ROWS, H, 100, 160))
  })
})
