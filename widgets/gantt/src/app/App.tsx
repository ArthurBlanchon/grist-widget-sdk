import { use, useCallback, useMemo, useRef, useState } from "react"
import { fr } from "date-fns/locale"

import { defineGristWidget, gristCellText, gristErrorText, useMessages, useWidgetLanguage, type GristColumnInfo } from "grist-widget-sdk"

import { firstScreen } from "@shared/grist/first-screen"
import { findMessages } from "@shared/grist/find-messages"
import { Beside, Count, Lead, Tools, WidgetFrame, type Heart, type Row } from "@shared/grist/frame"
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
  GanttTodayButton,
  GanttVirtualRows,
  type GanttDates,
  type GanttVirtualRow,
  type Range,
} from "@shared/kibo-ui/gantt"
import { Button } from "@shared/ui/button"
import { reportUrl } from "@shared/report-url"
import { ColumnPick, ColumnPicks, useColumnPick } from "@shared/grist/column-pick"
import { useRemembered } from "@shared/grist/find"
import { choice, column, defineSettings, formFields, shownRefs } from "@shared/grist/settings"
import { settingsView, useForNow } from "@shared/grist/settings-view"
import { SideButton, WidgetNote } from "@shared/grist/shell"
import { SlideButton } from "@shared/grist/slide"
import { slideMessages } from "@shared/grist/slide-messages"

import { choiceStyles } from "./colors"
import { calendarDay, toGristDay } from "./dates"
import { buildGroups, chartRows, labeled, span, type Task } from "./groups"
import { messages } from "./messages"
import { SlideChart, slideRows, type SlideNames } from "./slide"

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
const DATES = ["none", "below", "after"] as const satisfies readonly GanttDates[]

const isClosed = (saved: unknown) => saved === true
const isOpen = (closed: boolean) => !closed

const titleOf = (row: Row) => gristCellText(row.cells.Title!).trim()

export default function App() {
  const t = useMessages(messages)
  // What the rows are is their table's to say: the header is its name, the button adds to it, the form calls them rows.
  return <WidgetFrame newRow settings={settings} form={RecordSheet} rowName={(row) => titleOf(row) || t("untitled")} heart={Chart} />
}

function Chart({ rows: records, filtering, columns, options, tableName, open }: Heart<typeof settings.all>) {
  const t = useMessages(messages)
  const f = useMessages(findMessages)
  const s = useMessages(slideMessages)
  const { putOrAsk, say, own } = use(Frame)!
  // The list of the rows' names, closed by a person for themselves: the timeline takes its room, and the groups' names stay.
  const [closed, setClosed] = useRemembered(own ? `grist-widgets${location.pathname}gantt-list/${own}` : null, isClosed, isOpen)
  const [error, setError] = useState<string | null>(null)
  const locale = useWidgetLanguage()
  const number = useMemo(() => new Intl.NumberFormat(locale), [locale])
  // The buttons change the view for now; the settings say which scale it opens on.
  const [scale, setScale] = useForNow<Scale>(options.defaultScale)

  // What makes the sections and the rows: a person's own choice, in the menus over the rows' names; the settings say what they start on.
  const group = useColumnPick("groupBy", settings.all.groupBy, options.groupBy)
  const line = useColumnPick("rowBy", settings.all.rowBy, options.rowBy)
  const grouped = group.colId !== null
  const sequenced = line.colId !== null
  const [groupOf, lineOf] = [group.cellOf, line.cellOf]
  // The Choice colours, from their columns' settings in Grist: `columns` is new with the rows, they aren't.
  const [ofGroup, ofStatus] = [group.column?.widgetOptions, columns.get("Status")?.widgetOptions]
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
        group: labeled(grouped ? groupOf(row) : undefined, t("noGroup"), group.column),
        sequence: sequenced ? labeled(lineOf(row), t("noRow"), line.column) : { key: `task:${row.id}`, label: title },
        status: row.cells.Status ? gristCellText(row.cells.Status) : "",
      })
    }
    return { tasks: out, skipped: missing }
  }, [records, grouped, sequenced, groupOf, lineOf, group.column, line.column, nameOf, t])

  // Every task is on the chart; only the rows in view are drawn (GanttVirtualRows).
  const groups = useMemo(() => buildGroups(tasks, styles), [tasks, styles])
  const rows = useMemo(() => chartRows(groups, grouped), [groups, grouped])
  const virtualRows = useMemo<GanttVirtualRow[]>(() => rows.map(({ key, units, gapBefore }) => ({ key, units, gapBefore })), [rows])

  /** The days a slide shows: all those of the chart's tasks, whatever part of them is in view. */
  const slideDays = () => span(tasks)
  const titleLabel = columns.get("Title")?.label || t("pickTitle")
  const rowsLabel = (sequenced && (line.column?.label || line.colId)) || titleLabel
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
      {/* Before the table's name, "20 Projects": how many of its rows are on the chart. Under a search or a filter, the frame has said "3 of 20". */}
      <Count>{filtering ? "" : number.format(tasks.length)}</Count>
      {/* Before the title: closes the list of the rows' names and its menus, or opens it again. */}
      <Lead>
        <SideButton open={!closed} name={t(closed ? "openList" : "closeList")} onClick={() => setClosed(!closed)} />
      </Lead>
      <Tools>
        {skipped ? <span className="text-xs text-muted-foreground">{t("skipped", { n: skipped })}</span> : null}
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
            about={() => {
              // The days the slide's tasks cover, its last one whole.
              const { first, last } = slideRows(rows, slideDays(), options.dates)
              return new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).formatRange(first, last - 86_400_000)
            }}
            options={[
              { id: "names", label: t("slideNames"), first: "beside", of: [{ value: "beside", label: t("slideNamesBeside") }, { value: "after", label: t("slideNamesAfter") }, { value: "inside", label: t("slideNamesInside") }] },
              // As the chart has them, until changed for this image.
              { id: "dates", label: t("dates"), first: options.dates, of: DATES.map((value) => ({ value, label: t(value) })) },
              // The bars' colours are their statuses': without a Status, there is nothing to say of them.
              ...(columns.has("Status") ? [{ id: "legend", label: s("legend"), first: true }] : []),
            ]}
          >
            {() => {
              // At the click, for the slide of that moment.
              const days = slideDays()
              return ({ names, dates, legend }) => (
                <SlideChart
                  rows={rows}
                  days={days}
                  sequenced={sequenced}
                  names={names as SlideNames}
                  dates={dates as GanttDates}
                  legend={legend === true}
                  locale={locale === "fr" ? fr : undefined}
                  labels={labels}
                  label={rowsLabel}
                  durationLabel={t("duration")}
                />
              )
            }}
          </SlideButton>
        ) : null}
      </Tools>
      {error ? (
        <p role="alert" className="px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {tasks.length === 0 ? (
        <WidgetNote>{filtering ? f("noMatch") : t("empty", { table: tableName })}</WidgetNote>
      ) : (
        <div className="min-h-0 flex-1">
          <GanttProvider range={scale} dates={options.dates} sidebar={!closed} {...span(tasks)} locale={locale === "fr" ? fr : undefined} labels={labels}>
            {/* In the page's header, right after its title. */}
            <Beside>
              <GanttTodayButton />
            </Beside>
            {closed ? null : (
            <GanttSidebar
              today={false}
              // One word for both, as on the board: what makes the sections, then what shares a row in them.
              tools={
                <ColumnPicks label={t("groupBy")}>
                  <ColumnPick quiet label={t("groupBy")} none={t("ungrouped")} {...group} />
                  <ColumnPick quiet label={t("rowBy")} none={titleLabel} {...line} columns={line.columns.filter((one) => one.colId !== columns.get("Title")?.colId)} />
                </ColumnPicks>
              }
              label={rowsLabel}
              durationLabel={t("duration")}
            >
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
            )}
            <GanttTimeline>
              <GanttHeader />
              <GanttToday />
              <GanttFeatureList>
                <GanttVirtualRows rows={virtualRows}>
                  {(i, view) => {
                    const row = rows[i]!
                    return row.kind === "group" ? <GanttFeatureListGroupHeader name={closed ? row.group.name : undefined} /> : <GanttFeatureRow features={row.sequence.features} onTake={take} onMove={move} onOpen={show} visible={view} />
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

/** What a chart can be grouped by, as the columns it used to map: a text, a choice, a reference. */
const groupable = ({ type = "" }: GristColumnInfo) => /^(Text|Choice|Ref)(:|$)/.test(type)

export const settings = defineSettings(messages, {
  groupBy: column({ label: "groupBy", hint: "groupByHint", of: groupable, mapped: "Group" }),
  rowBy: column({ label: "rowBy", hint: "rowByHint", of: groupable, mapped: "Sequence" }),
  defaultScale: choice({ label: "defaultScale", hint: "defaultScaleHint", of: SCALES, default: "weekly" }),
  dates: choice({ label: "dates", hint: "datesHint", of: DATES, default: "none" }),
  refs: shownRefs(),
  form: formFields({ label: "formTitle", hint: "formHint" }),
})

export const Settings = settingsView(settings)

export const FirstScreen = firstScreen(widget, messages, { Title: "pickTitle", Start: "pickStart", End: "pickEnd" }, guess)
