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
  type GanttVirtualRow,
  type Range,
} from "@shared/kibo-ui/gantt"
import { Button } from "@shared/ui/button"
import { reportUrl } from "@shared/report-url"
import { choice, defineSettings, formFields } from "@shared/grist/settings"
import { settingsView, useForNow } from "@shared/grist/settings-view"
import { WidgetNote } from "@shared/grist/shell"
import { SlideButton } from "@shared/grist/slide"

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
          <SlideButton title={t("title")} label="Image">
            <SlideChart rows={rows} {...span(tasks)} locale={locale} />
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
          <GanttProvider range={scale} {...span(tasks)} locale={locale === "fr" ? fr : undefined} labels={labels}>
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

/** Rows a slide holds and stays readable. */
const SLIDE_ROWS = 16

/**
 * A trial: the chart on a slide. The whole span of the tasks in the slide's width, a month per column,
 * a row per line with its name beside it; past what a slide holds, how many rows are left out.
 */
function SlideChart({ rows, from, to, locale }: { rows: readonly ChartRow[]; from: Date; to: Date; locale: string }) {
  const first = new Date(from.getFullYear(), from.getMonth(), 1)
  const end = new Date(to.getFullYear(), to.getMonth() + 1, 1)
  const months = Array.from({ length: (end.getFullYear() - first.getFullYear()) * 12 + end.getMonth() - first.getMonth() }, (_, i) => new Date(first.getFullYear(), first.getMonth() + i, 1))
  const share = (day: Date) => `${((day.getTime() - first.getTime()) / (end.getTime() - first.getTime())) * 100}%`
  // A month in so many, where they are too many to name each.
  const every = Math.ceil(months.length / 12)
  const month = new Intl.DateTimeFormat(locale, months.length > 12 ? { month: "short", year: "2-digit" } : { month: "short" })
  const shown = rows.slice(0, SLIDE_ROWS)
  const left = rows.slice(SLIDE_ROWS).filter((row) => row.kind === "sequence").length
  const today = new Date()
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1 text-sm">
      <div className="flex border-b pb-1 text-xs text-muted-foreground">
        <span className="w-56 shrink-0" />
        <div className="flex flex-1">
          {months.map((m, i) => (
            <span key={i} className="flex-1 overflow-visible border-l pl-1 whitespace-nowrap">
              {i % every ? "" : month.format(m)}
            </span>
          ))}
        </div>
      </div>
      {shown.map((row) =>
        row.kind === "group" ? (
          <p key={row.key} className="flex items-center gap-2 pt-1 font-semibold">
            <span className="size-2.5 rounded-full" style={{ background: row.group.color }} />
            {row.group.name}
          </p>
        ) : (
          <div key={row.key} className="flex items-center">
            <span className="w-56 shrink-0 truncate pr-3">{row.sequence.name}</span>
            <div className="relative h-6 flex-1 rounded-sm bg-muted/50">
              {today > first && today < end ? <span className="absolute inset-y-0 border-l border-destructive" style={{ left: share(today) }} /> : null}
              {row.sequence.features.map((bar) => (
                <span
                  key={bar.id}
                  className="absolute inset-y-0.5 truncate rounded-sm px-1.5 text-xs leading-5"
                  style={{ left: share(bar.startAt), right: `calc(100% - ${share(new Date(bar.endAt.getTime() + 86400000))})`, background: bar.status.color, color: bar.status.textColor }}
                >
                  {bar.name}
                </span>
              ))}
            </div>
          </div>
        ),
      )}
      {left ? <p className="pt-1 text-muted-foreground">+ {left}</p> : null}
    </div>
  )
}

export const settings = defineSettings(messages, {
  defaultScale: choice({ label: "defaultScale", hint: "defaultScaleHint", of: SCALES, default: "weekly" }),
  form: formFields({ label: "formTitle", hint: "formHint" }),
})

export const Settings = settingsView(settings)

export const FirstScreen = firstScreen(widget, messages, { Title: "pickTitle", Start: "pickStart", End: "pickEnd" }, guess)
