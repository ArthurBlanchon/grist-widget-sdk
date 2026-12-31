/**
 * The chart on a slide: the chart's own calendar ({@link GanttStill}: the same header, rows and
 * bars as the widget's), fitted to the slide's width over the days in view, with the rows a slide
 * holds. What the chart draws, the slide draws. Nothing here reads the page: the rows, the days
 * and the choices are given, so the slide can be drawn anywhere.
 */
import type { Locale } from "date-fns"

import { SlideLegend, SlideMore, SlideScale } from "@shared/grist/slide"
import {
  GanttFeatureList,
  GanttFeatureListGroupHeader,
  GanttFeatureRow,
  GanttHeader,
  GanttSidebar,
  GanttSidebarGroupHeader,
  GanttSidebarItem,
  GanttStill,
  GanttTimeline,
  GanttToday,
  GanttVirtualRows,
  ganttRowHeight,
  ganttRowsHeight,
  type GanttBars,
  type GanttDates,
  type GanttLabels,
  type GanttView,
} from "@shared/kibo-ui/gantt"
import { packSubRows, type PlacedFeature } from "@shared/kibo-ui/gantt/row-layout"

import type { ChartRow } from "./groups"

/** A slide's room for the chart, in pixels (computed sizes, not styles): its width, the names' beside the rows, the rows' height; and a letter's width, which tells the room a name after its bar takes. */
const SLIDE_WIDTH = 1184
const SLIDE_NAMES = 224
const SLIDE_ROWS = 400
/** The header's height over the rows, the gap before a group, and the smallest a chart is drawn on a slide: past it, rows are left out. */
const SLIDE_HEADER = 60
const SLIDE_GAP = 16
const SLIDE_LEAST = 0.6
const LETTER = 6.5
const DAY = 86_400_000

type SlideRow = ChartRow & { lines: number; placed: PlacedFeature[] }

/**
 * What a slide holds of the chart: the rows with a task in the days given (the chart's: all its tasks'), their bars packed as the
 * chart packs them, a group's name only over such a row; as many as a slide holds, and how many rows
 * are left out. Then the days those tasks cover there, first and last: the slide starts on the first.
 * `dates` says where the bars say their days: under their names, a slide holds fewer lines.
 */
export function slideRows(rows: readonly ChartRow[], { from, to }: GanttView, dates: GanttDates = "none") {
  const [first, end] = [from.getTime(), to.getTime() + DAY]
  const inView = rows.flatMap((row): SlideRow[] => {
    if (row.kind === "group") return [{ ...row, lines: 1, placed: [] }]
    const { placed, subRows } = packSubRows(row.sequence.features.filter((bar) => bar.endAt.getTime() + DAY > first && bar.startAt.getTime() < end))
    return placed.length ? [{ ...row, placed, lines: subRows }] : []
  })
  const filled = inView.filter((row, i) => row.kind === "sequence" || inView[i + 1]?.kind === "sequence")
  // The chart is drawn smaller to hold every row, down to the smallest it stays readable at; then the lines it holds.
  const line = ganttRowHeight(dates)
  const all = SLIDE_HEADER + filled.reduce((sum, row) => sum + row.lines * line + (row.kind === "group" ? SLIDE_GAP : 0), 0)
  const by = Math.min(1, Math.max(SLIDE_LEAST, (SLIDE_HEADER + SLIDE_ROWS) / all))
  const lines = Math.floor(((SLIDE_HEADER + SLIDE_ROWS) / by - SLIDE_HEADER) / line)
  // A group's name is never the last thing said.
  const held = filled.filter((_, i) => filled.slice(0, i + 1).reduce((lines, row) => lines + row.lines, 0) <= lines)
  const shown = held.at(-1)?.kind === "group" ? held.slice(0, -1) : held
  const left = filled.filter((row) => row.kind === "sequence").length - shown.filter((row) => row.kind === "sequence").length
  const bars = shown.flatMap((row) => row.placed)
  return {
    shown,
    left,
    by,
    first: Math.max(first, Math.min(...bars.map((bar) => bar.startAt.getTime()))),
    last: Math.min(end, Math.max(...bars.map((bar) => bar.endAt.getTime() + DAY))),
  }
}

/** Where a slide writes the tasks' names: beside the rows, after their bars, or in them. */
export type SlideNames = "beside" | "after" | "inside"

type SlideChartProps = {
  rows: readonly ChartRow[]
  /** The days the slide is of: all those of the chart's tasks. */
  days: GanttView
  /** Whether a row holds several tasks, and so has a name of its own. */
  sequenced: boolean
  names: SlideNames
  dates: GanttDates
  legend: boolean
  locale?: Locale
  labels: GanttLabels
  /** The sidebar's headings: what the rows are, and how long they last. */
  label: string
  durationLabel: string
}

const still = () => undefined

/**
 * `names` says where a task is named. Beside the rows: in the chart's sidebar; a row of several
 * tasks (`sequenced`) has its own name there, and its tasks' in their bars, or after them where
 * they fit. After the bars: whole, the slide keeping room for them past the last day, and the
 * sidebar's room given to the timeline unless the rows have names of their own. In the bars: cut
 * where a bar is too short. `dates` writes each task's first and last day as the chart does: under
 * its name, or after its bar, the slide keeping room for them past the last day. `legend` names the statuses of the
 * bars drawn, each by its colour.
 */
export function SlideChart({ rows, days, sequenced, names, dates, legend, locale, labels, label, durationLabel }: SlideChartProps) {
  const sidebar = sequenced || names === "beside" ? SLIDE_NAMES : 0
  const { shown, left, first, last, by } = slideRows(rows, days, dates)
  const width = SLIDE_WIDTH / by - sidebar
  // Past the last day, the room of what goes after the bars, names or days: the longest reach from its bar's end.
  const [after, daysWidth] = [names === "after" ? 1 : 0, 15 * LETTER + 12]
  const reach = (bar: PlacedFeature) => {
    const name = after * (bar.name.length * LETTER + 12)
    return Math.min(width / 2, dates === "below" ? after * Math.max(name, daysWidth) : name + (dates === "after" ? daysWidth : 0))
  }
  const end =
    after || dates === "after"
      ? Math.max(last, ...shown.flatMap((row) => row.placed.map((bar) => (Math.min(last, bar.endAt.getTime() + DAY) * width - reach(bar) * first) / (width - reach(bar)))))
      : last
  const bars: GanttBars = { names: names === "beside" ? (sequenced ? "auto" : "none") : names, dates }
  const virtual = shown.map((row, i) => ({ key: row.key, units: row.lines, gapBefore: row.gapBefore && i > 0 }))

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1 text-sm">
     <SlideScale by={by}>
      <GanttStill from={new Date(first)} to={new Date(Math.ceil(end / DAY) * DAY - DAY)} width={width} sidebar={sidebar} height={ganttRowsHeight(virtual, dates)} bars={bars} locale={locale} labels={labels}>
        {sidebar ? (
          <GanttSidebar label={label} durationLabel={durationLabel}>
            <GanttVirtualRows rows={virtual}>
              {(i) => {
                const row = shown[i]!
                return row.kind === "group" ? <GanttSidebarGroupHeader name={row.group.name} /> : <GanttSidebarItem name={row.sequence.name} color={row.group.color} features={row.placed} rowCount={row.lines} />
              }}
            </GanttVirtualRows>
          </GanttSidebar>
        ) : null}
        <GanttTimeline>
          <GanttHeader />
          <GanttToday />
          <GanttFeatureList>
            <GanttVirtualRows rows={virtual}>
              {(i, view) => {
                const row = shown[i]!
                return row.kind === "group" ? <GanttFeatureListGroupHeader name={sidebar ? undefined : row.group.name} /> : <GanttFeatureRow features={row.placed} onTake={still} onMove={still} onOpen={still} visible={view} />
              }}
            </GanttVirtualRows>
          </GanttFeatureList>
        </GanttTimeline>
      </GanttStill>
     </SlideScale>
      <SlideMore n={left} className="pt-1 text-muted-foreground" />
      {legend ? <SlideLegend entries={shown.flatMap((row) => row.placed.flatMap(({ status }) => (status.name ? { name: status.name, colour: status.color } : [])))} /> : null}
    </div>
  )
}
