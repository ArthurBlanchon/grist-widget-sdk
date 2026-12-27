import { useCallback, useMemo } from "react"
import { fr } from "date-fns/locale"

import { defineGristWidget, gristCellText, useMessages, useWidgetLanguage, type GristWidgetRow } from "grist-widget-sdk"

import { Count, Tools, WidgetFrame, type Heart } from "@shared/frame"
import { firstScreen } from "@shared/grist/first-screen"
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

import { choiceStyles } from "./colors"
import { calendarDay, toGristDay } from "./dates"
import { buildGroups, chartRows, labeled, span, type Task } from "./groups"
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

type Row = GristWidgetRow<typeof widget>

export default function App() {
  return <WidgetFrame widget={widget} settings={settings} heart={Chart} t={useMessages(messages)} />
}

function Chart({ rows: records, columns, options, open, write }: Heart<Row, typeof settings.all>) {
  const t = useMessages(messages)
  const locale = useWidgetLanguage()
  // The buttons change the view for now; the settings say which scale it opens on.
  const [scale, setScale] = useForNow<Scale>(options.defaultScale)

  const grouped = columns.has("Group")
  const sequenced = columns.has("Sequence")
  // The Choice colours, from their columns' settings in Grist: `columns` is new each time a row is selected, they aren't.
  const [ofGroup, ofStatus] = [columns.get("Group")?.widgetOptions, columns.get("Status")?.widgetOptions]
  const styles = useMemo(() => ({ group: choiceStyles(ofGroup), status: choiceStyles(ofStatus) }), [ofGroup, ofStatus])

  const nameOf = useCallback((row: Row) => gristCellText(row.cells.Title).trim() || t("untitled"), [t])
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
  /** A bar moved or resized: its row's Start and End, as the days it now covers. */
  const move = (id: string, start: Date, end: Date) => write(rowOf(id), { Start: toGristDay(start), End: toGristDay(end) })

  return (
    <>
      <Count>
        {t("statTasks", { n: tasks.length })}
        {skipped ? ` · ${t("skipped", { n: skipped })}` : ""}
      </Count>
      <Tools>
        <div className="flex items-center gap-1 rounded-lg border p-0.5" role="group" aria-label={t("scale")}>
          {SCALES.map((value) => (
            <Button key={value} variant={scale === value ? "secondary" : "ghost"} size="xs" aria-pressed={scale === value} onClick={() => setScale(value)}>
              {t(value)}
            </Button>
          ))}
        </div>
      </Tools>
      {tasks.length === 0 ? (
        <WidgetNote>{t("empty")}</WidgetNote>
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
                    return row.kind === "group" ? <GanttFeatureListGroupHeader /> : <GanttFeatureRow features={row.sequence.features} onMove={move} onOpen={(id) => open(rowOf(id), nameOf(rowOf(id)))} visible={view} />
                  }}
                </GanttVirtualRows>
              </GanttFeatureList>
            </GanttTimeline>
          </GanttProvider>
        </div>
      )}
    </>
  )
}

export const settings = defineSettings(messages, {
  defaultScale: choice({ label: "defaultScale", hint: "defaultScaleHint", of: SCALES, default: "weekly" }),
  form: formFields({ label: "formTitle", hint: "formHint" }),
})

export const Settings = settingsView(settings)

export const FirstScreen = firstScreen(widget, messages, { Title: "pickTitle", Start: "pickStart", End: "pickEnd" }, guess)
