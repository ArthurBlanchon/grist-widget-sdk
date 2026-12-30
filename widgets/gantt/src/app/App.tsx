import { use, useCallback, useMemo, useRef, useState, type ComponentProps } from "react"
import { fr } from "date-fns/locale"

import { defineGristWidget, gristCellText, gristErrorText, useMessages, useWidgetLanguage } from "grist-widget-sdk"

import { firstScreen } from "@shared/grist/first-screen"
import { FilterBar, SearchAndFilter, useRowFind } from "@shared/grist/find"
import { findMessages } from "@shared/grist/find-messages"
import { Count, Tools, WidgetFrame, type Heart, type Row } from "@shared/grist/frame"
import { Frame } from "@shared/grist/frame-context"
import { RecordSheet } from "@shared/grist/record-sheet"
import { guess } from "./guess"
import { LOCALES } from "@shared/i18n"
import {
  GanttFeatureList,
  GanttFeatureListGroupHeader,
  GanttFeatureRow,
  GanttHeader,
  GanttProvider,
  GanttSidebar,
  GanttSidebarGroupHeader,
  GanttSidebarItem,
  GanttTimeline,
  GanttToday,
  GanttVirtualRows,
  type GanttView,
  type GanttVirtualRow,
  type Range,
} from "@shared/kibo-ui/gantt"
import { Button } from "@shared/ui/button"
import { reportUrl } from "@shared/report-url"
import { choice, defineSettings, formFields } from "@shared/grist/settings"
import { settingsView, useForNow } from "@shared/grist/settings-view"
import { WidgetNote } from "@shared/grist/shell"
import { SlideButton, SlideMore } from "@shared/grist/slide"
import { packSubRows, type PlacedFeature } from "@shared/kibo-ui/gantt/row-layout"

import { choiceStyles } from "./colors"
import { calendarDay, toGristDay } from "./dates"
import { buildGroups, chartRows, labeled, span, type ChartRow, type Task } from "./groups"
import { messages } from "./messages"

export const widget = defineGristWidget({
  title: "Gantt chart",
  description: "Tasks on a timeline, grouped and in rows; drag a bar to move it, or its ends to change its dates.",
  reportUrl: reportUrl(),
  languages: LOCALES,
  requiredAccess: "full",
  // Grist's "Open configuration" opens the widget's configuration view, as its settings icon does.
  hasCustomOptions: true,
  optionsVersion: 1,
  columns: [
    { name: "Title", type: "Text", title: "Task" },
    { name: "Start", type: "Date", title: "Start date" },
    { name: "End", type: "Date", title: "End date" },
    { name: "Group", type: "Text,Choice,Ref", optional: true, title: "Group (a section of the sidebar)" },
    { name: "Sequence", type: "Text,Choice,Ref", optional: true, title: "Row (tasks that share a timeline row)" },
    { name: "Status", type: "Choice", optional: true, title: "Status (bar colour, from its choices)" },
  ],
})

const SCALES = ["daily", "weekly", "monthly"] as const satisfies readonly Range[]
type Scale = (typeof SCALES)[number]

const titleOf = (row: Row) => gristCellText(row.cells.Title!).trim()

export default function App() {
  const t = useMessages(messages)
  return <WidgetFrame title={t("title")} settings={settings} form={TaskSheet} rowName={(row) => titleOf(row) || t("untitled")} heart={Chart} />
}

/** The row's form, in a task's words. */
function TaskSheet(props: ComponentProps<typeof RecordSheet>) {
  return <RecordSheet {...props} t={useMessages(messages)} />
}

function Chart({ rows: all, columns, text, options, open }: Heart<typeof settings.all>) {
  const t = useMessages(messages)
  const f = useMessages(findMessages)
  // The person's own search and filter: the chart is made of the rows they let through.
  const { rows: records, ...found } = useRowFind({ rows: all, columns, text })
  const { putOrAsk, say } = use(Frame)!
  const [error, setError] = useState<string | null>(null)
  const locale = useWidgetLanguage()
  // The buttons change the view for now; the settings say which scale it opens on.
  const [scale, setScale] = useForNow<Scale>(options.defaultScale)

  const grouped = columns.has("Group")
  const sequenced = columns.has("Sequence")
  // The Choice colours, from their columns' settings in Grist: `columns` is new with the rows, they aren't.
  const [ofGroup, ofStatus] = [columns.get("Group")?.widgetOptions, columns.get("Status")?.widgetOptions]
  const styles = useMemo(() => ({ group: choiceStyles(ofGroup), status: choiceStyles(ofStatus) }), [ofGroup, ofStatus])

  const nameOf = useCallback((row: Row) => titleOf(row) || t("untitled"), [t])
  const { tasks, skipped } = useMemo(() => {
    const out: Task[] = []
    let missing = 0
    for (const row of records) {
      const [start, end] = [row.Start && calendarDay(row.Start), row.End && calendarDay(row.End)]
      if (!start || !end || end < start) {
        missing++
        continue
      }
      const title = nameOf(row)
      out.push({
        id: row.id,
        title,
        start,
        end,
        group: labeled(row.cells.Group, t("noGroup")),
        sequence: sequenced ? labeled(row.cells.Sequence, t("noRow")) : { key: `task:${row.id}`, label: title },
        status: row.cells.Status ? gristCellText(row.cells.Status) : "",
      })
    }
    return { tasks: out, skipped: missing }
  }, [records, sequenced, nameOf, t])

  // Every task is on the chart; only the rows in view are drawn (GanttVirtualRows).
  const groups = useMemo(() => buildGroups(tasks, styles), [tasks, styles])
  const rows = useMemo(() => chartRows(groups, grouped), [groups, grouped])
  const virtualRows = useMemo<GanttVirtualRow[]>(() => rows.map(({ key, units, gapBefore }) => ({ key, units, gapBefore })), [rows])

  // The days the timeline shows, asked for when a slide is made of them.
  const view = useRef<() => GanttView | null>(null)
  /** The days a slide shows: those in view; all the tasks' before the timeline has a width. */
  const slideDays = () => view.current?.() ?? span(tasks)
  const labels = useMemo(() => ({ today: t("today"), week: (n: number) => t("week", { n }) }), [t])
  const rowOf = (id: string) => records.find((row) => row.id === Number(id))!
  // The row of the bar the mouse holds, as it was when it took it: what someone changes meanwhile is never written over.
  const taken = useRef<Row>(undefined)
  const take = (id: string) => void (taken.current = rowOf(id))
  // Where each bar was last moved to.
  const last = useRef(new Map<string, Date>())
  /** A bar moved or resized: its row's Start and End, as the days it now covers. Refused, it goes back, and the reason is above the chart until another is chosen; not where it has been moved again meanwhile. */
  const move = (id: string, start: Date, end: Date) => {
    setError(null)
    say(null)
    last.current.set(id, start)
    return putOrAsk(taken.current!, { Start: { kind: "date", value: toGristDay(start) }, End: { kind: "date", value: toGristDay(end) } }).catch(
      (err) => last.current.get(id) === start && setError(t("saveFailed", { error: gristErrorText(err) })),
    )
  }
  const show = (id: string) => {
    setError(null)
    open(rowOf(id))
  }

  return (
    // Edge to edge, past the page's padding; the chart scrolls in itself, and a message lies over its foot.
    <div className="absolute inset-0 flex flex-col">
      <Count>
        {found.found.filtering ? f("shownOf", { shown: records.length, n: all.length }) : t("statTasks", { n: tasks.length })}
        {skipped ? ` · ${t("skipped", { n: skipped })}` : ""}
      </Count>
      <Tools>
        <SearchAndFilter {...found} />
        <div className="flex items-center gap-1 rounded-lg border p-0.5" role="group" aria-label={t("scale")}>
          {SCALES.map((value) => (
            <Button key={value} variant={scale === value ? "secondary" : "ghost"} size="xs" aria-pressed={scale === value} onClick={() => setScale(value)}>
              {t(value)}
            </Button>
          ))}
        </div>
        {tasks.length ? (
          <SlideButton
            title={t("title")}
            about={() => new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).formatRange(slideDays().from, slideDays().to)}
            options={[
              { id: "names", label: t("slideNames"), first: "beside", of: [{ value: "beside", label: t("slideNamesBeside") }, { value: "inside", label: t("slideNamesInside") }] },
              { id: "dates", label: t("slideDates"), first: false },
            ]}
          >
            {() => {
              // At the click, for the slide of that moment: the days in view, and today.
              // oxlint-disable-next-line react/purity
              const [days, today] = [slideDays(), Date.now()]
              return ({ names, dates }) => <SlideChart rows={rows} {...days} today={today} sequenced={sequenced} inside={names === "inside"} dates={dates === true} locale={locale} />
            }}
          </SlideButton>
        ) : null}
      </Tools>
      <FilterBar {...found} className="flex shrink-0 flex-wrap items-center gap-1.5 border-b px-3 py-2" />
      {error ? (
        <p role="alert" className="px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {tasks.length === 0 ? (
        <WidgetNote>{found.found.filtering ? f("noMatch") : t("empty")}</WidgetNote>
      ) : (
        <div className="min-h-0 flex-1">
          <GanttProvider view={view} range={scale} {...span(tasks)} locale={locale === "fr" ? fr : undefined} labels={labels}>
            <GanttSidebar label={columns.get(sequenced ? "Sequence" : "Title")?.label ?? ""} durationLabel={t("duration")}>
              <GanttVirtualRows rows={virtualRows}>
                {(i) => {
                  const row = rows[i]!
                  return row.kind === "group" ? (
                    <GanttSidebarGroupHeader name={row.group.name} />
                  ) : (
                    <GanttSidebarItem name={row.sequence.name} color={row.group.color} features={row.sequence.features} rowCount={row.units} />
                  )
                }}
              </GanttVirtualRows>
            </GanttSidebar>
            <GanttTimeline>
              <GanttHeader />
              <GanttToday />
              <GanttFeatureList>
                <GanttVirtualRows rows={virtualRows}>
                  {(i, view) => {
                    const row = rows[i]!
                    return row.kind === "group" ? <GanttFeatureListGroupHeader /> : <GanttFeatureRow features={row.sequence.features} onTake={take} onMove={move} onOpen={show} visible={view} />
                  }}
                </GanttVirtualRows>
              </GanttFeatureList>
            </GanttTimeline>
          </GanttProvider>
        </div>
      )}
    </div>
  )
}

/** Lines of bars a slide holds and stays readable; a letter's width in a bar, and the timeline's on a slide, in pixels: what decides where a bar's name goes. */
const SLIDE_LINES = 16
const LETTER = 6.5
const SLIDE_TIMELINE = 960
/** The room of the names beside the rows (w-56), which the timeline takes when they are in the bars. */
const SLIDE_NAMES = 224
const DAY = 86_400_000

/**
 * The chart on a slide: the days in view in the slide's width, the rows that have a task there, each
 * with its name beside it and its tasks that overlap one under another. A task's name is in its bar,
 * or after it where it fits: on a row of several (`sequenced`), or `inside`, which takes the names
 * from beside the rows that hold one task each and gives their room to the timeline. `dates` adds
 * each task's first and last day to that. Past what a slide holds, how many rows are left out.
 */
type SlideRow = ChartRow & { lines: number; placed: PlacedFeature[] }

function SlideChart({ rows, from, to, today, sequenced, inside, dates, locale }: { rows: readonly ChartRow[]; from: Date; to: Date; today: number; sequenced: boolean; inside: boolean; dates: boolean; locale: string }) {
  // The names beside the rows: the rows' own, or their one task's unless it is in its bar.
  const beside = sequenced || !inside
  const named = sequenced || inside
  const timeline = SLIDE_TIMELINE + (beside ? 0 : SLIDE_NAMES)
  const short = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" })
  const [first, end] = [from.getTime(), to.getTime() + DAY]
  const share = (time: number) => `${((Math.min(end, Math.max(first, time)) - first) / (end - first)) * 100}%`
  // A tick a month, or a week where the months would be two or three.
  const weekly = end - first < 70 * DAY
  const ticks: Date[] = []
  for (let time = new Date(from.getFullYear(), from.getMonth(), from.getDate()).getTime(); time < end; time = new Date(time).setDate(new Date(time).getDate() + 1)) {
    const day = new Date(time)
    if (weekly ? day.getDay() === 1 : day.getDate() === 1) ticks.push(day)
  }
  const every = Math.ceil(ticks.length / 12)
  const tick = new Intl.DateTimeFormat(locale, weekly ? { day: "numeric", month: "short" } : ticks.length > 12 ? { month: "short", year: "2-digit" } : { month: "long" })

  // The rows with a task in view, their bars packed as the chart packs them; a group's name only over such a row.
  const inView = rows.flatMap((row): SlideRow[] => {
    if (row.kind === "group") return [{ ...row, lines: 1, placed: [] }]
    const { placed, subRows } = packSubRows(row.sequence.features.filter((bar) => bar.endAt.getTime() + DAY > first && bar.startAt.getTime() < end))
    return placed.length ? [{ ...row, placed, lines: subRows }] : []
  })
  const filled = inView.filter((row, i) => row.kind === "sequence" || inView[i + 1]?.kind === "sequence")
  // As many as a slide holds, a group's name never the last thing said.
  const held = filled.filter((_, i) => filled.slice(0, i + 1).reduce((lines, row) => lines + row.lines, 0) <= SLIDE_LINES)
  const shown = held.at(-1)?.kind === "group" ? held.slice(0, -1) : held
  const left = filled.filter((row) => row.kind === "sequence").length - shown.filter((row) => row.kind === "sequence").length

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1 text-sm">
      <div className="flex border-b pb-1 text-xs text-muted-foreground">
        {beside ? <span className="w-56 shrink-0" /> : null}
        <div className="relative h-4 flex-1">
          {ticks.map((day, i) =>
            i % every ? null : (
              <span key={day.getTime()} className="absolute inset-y-0 border-l pl-1 whitespace-nowrap" style={{ left: share(day.getTime()) }}>
                {tick.format(day)}
              </span>
            ),
          )}
        </div>
      </div>
      {shown.map((row) =>
        row.kind === "group" ? (
          <p key={row.key} className="flex items-center gap-2 pt-1 font-semibold">
            <span className="size-2.5 rounded-full" style={{ background: row.group.color }} />
            {row.group.name}
          </p>
        ) : (
          <div key={row.key} data-slide-row="" className="flex items-start">
            {beside ? <span className="w-56 shrink-0 truncate pr-3 leading-6">{row.sequence.name}</span> : null}
            <div className="relative flex flex-1 flex-col rounded-sm bg-muted/50">
              {today > first && today < end ? <span className="absolute inset-y-0 border-l border-destructive" style={{ left: share(today) }} /> : null}
              {Array.from({ length: row.lines }, (_, line) => (
                <div key={line} className="relative h-6">
                  {row.placed
                    .filter((bar) => bar.subRow === line)
                    .map((bar) => {
                      const [start, stop] = [Math.max(first, bar.startAt.getTime()), Math.min(end, bar.endAt.getTime() + DAY)]
                      const room = (time: number) => ((time - start) / (end - first)) * timeline
                      const days = dates ? `${short.format(bar.startAt)} → ${short.format(bar.endAt)}` : ""
                      const letters = ((named ? bar.name.length : 0) + days.length) * LETTER + (named && days ? 20 : 12)
                      const said = (
                        <>
                          {named ? <span className="font-medium">{bar.name}</span> : null}
                          {days ? <span className={named ? "pl-2 opacity-75" : "opacity-75"}>{days}</span> : null}
                        </>
                      )
                      const within = letters < room(stop)
                      // After the bar, where it doesn't fit in it and the next one leaves it room.
                      const after = !within && letters < room(Math.min(end, bar.nextAt?.getTime() ?? end)) - room(stop)
                      return (
                        <span key={bar.id} className="absolute inset-y-0.5 flex items-center text-xs" style={{ left: share(start) }}>
                          <span className="h-full shrink-0 truncate rounded-sm px-1.5 leading-5" style={{ width: room(stop), background: bar.status.color, color: bar.status.textColor }}>
                            {within || !after ? said : null}
                          </span>
                          {after ? <span className="pl-1.5 whitespace-nowrap">{said}</span> : null}
                        </span>
                      )
                    })}
                </div>
              ))}
            </div>
          </div>
        ),
      )}
      <SlideMore n={left} className="pt-1 text-muted-foreground" />
    </div>
  )
}

export const settings = defineSettings(messages, {
  defaultScale: choice({ label: "defaultScale", hint: "defaultScaleHint", of: SCALES, default: "weekly" }),
  form: formFields({ label: "formTitle", hint: "formHint" }),
})

export const Settings = settingsView(settings)

export const FirstScreen = firstScreen(widget, messages, { Title: "pickTitle", Start: "pickStart", End: "pickEnd" }, guess)
