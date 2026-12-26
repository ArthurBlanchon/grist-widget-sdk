import { useCallback, useMemo, useState } from "react"
import { fr } from "date-fns/locale"

import { defineGristWidget, gristCellText, gristErrorText, useMessages, useWidgetLanguage } from "grist-widget-sdk"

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
import { useTableColumns } from "@shared/grist/form-settings"
import { RecordSheet } from "@shared/grist/record-sheet"
import { messages as shared } from "@shared/grist/messages"
import { choice, defineSettings, formFields } from "@shared/grist/settings"
import { SettingsButton, settingsView, useForNow } from "@shared/grist/settings-view"
import { WidgetNote, WidgetShell } from "@shared/grist/shell"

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

/** The days a bar was dropped on, as its row's Start and End. */
type Days = { Start: string; End: string }
const NONE: ReadonlyMap<number, Days> = new Map()

export default function App() {
  const w = widget.useGrist()
  const t = useMessages(messages)
  const g = useMessages(shared)
  const locale = useWidgetLanguage()
  // The buttons change the view for now; the settings say which scale it opens on.
  const [scale, setScale] = useForNow<Scale>(settings.read(w.widgetOptions).defaultScale)
  const [error, setError] = useState<string | null>(null)

  // The table's columns: the Choice colours, from their settings in Grist, and the task form's fields.
  const tableId = w.currentTableId
  // The task open in the side panel: a bar clicked, or Enter or Space on it.
  const [openId, setOpenId] = useState<number | null>(null)
  // Read again each time a task opens: Grist sends a widget only its mapped columns, so a
  // column added or renamed since shows up in the next panel opened.
  const table = useTableColumns(w.listColumns, tableId, openId)
  const { columns } = table
  const { setCursorPosition } = w
  const openTask = useCallback(
    (id: string) => {
      const rowId = Number(id)
      setError(null)
      void setCursorPosition({ rowId })
      setOpenId(rowId)
    },
    [setCursorPosition],
  )

  const colOf = (name: string) => {
    const id = w.mappings[name]
    return typeof id === "string" ? id : undefined
  }
  const groupCol = colOf("Group")
  const sequenceCol = colOf("Sequence")
  const statusCol = colOf("Status")
  const styles = useMemo(
    () => ({
      group: choiceStyles(groupCol ? columns.get(groupCol)?.widgetOptions : undefined),
      status: choiceStyles(statusCol ? columns.get(statusCol)?.widgetOptions : undefined),
    }),
    [columns, groupCol, statusCol],
  )

  // A bar stays where it is dropped until Grist answers: once it refuses, or sends the rows again
  // (`w.records`, new each time), the row says where the bar is.
  const [dropped, setDropped] = useState({ rows: w.records, days: NONE })
  const held = dropped.rows === w.records ? dropped.days : NONE

  const { tasks, skipped } = useMemo(() => {
    const out: Task[] = []
    let missing = 0
    for (const row of w.mappedRecords ?? []) {
      const { Start, End } = held.get(row.id) ?? row
      const [start, end] = [Start && calendarDay(Start), End && calendarDay(End)]
      if (!start || !end || end < start) {
        missing++
        continue
      }
      const title = gristCellText(row.cells.Title).trim() || t("untitled")
      out.push({
        id: row.id,
        title,
        start,
        end,
        group: labeled(row.cells.Group, t("noGroup")),
        sequence: sequenceCol ? labeled(row.cells.Sequence, t("noRow")) : { key: `task:${row.id}`, label: title },
        status: row.cells.Status ? gristCellText(row.cells.Status) : "",
      })
    }
    return { tasks: out, skipped: missing }
  }, [w.mappedRecords, held, sequenceCol, t])

  // Every task is on the chart; only the rows in view are drawn (GanttVirtualRows).
  const groups = useMemo(() => buildGroups(tasks, styles), [tasks, styles])
  const rows = useMemo(() => chartRows(groups, Boolean(groupCol)), [groups, groupCol])
  const virtualRows = useMemo<GanttVirtualRow[]>(() => rows.map(({ key, units, gapBefore }) => ({ key, units, gapBefore })), [rows])

  const labels = useMemo(() => ({ today: t("today"), week: (n: number) => t("week", { n }) }), [t])

  /** A bar moved or resized: its row's Start and End, as the days it now covers. */
  async function move(id: string, startAt: Date, endAt: Date) {
    const rowId = Number(id)
    const days = { Start: toGristDay(startAt), End: toGristDay(endAt) }
    setError(null)
    setDropped({ rows: w.records, days: new Map(held).set(rowId, days) })
    try {
      // The chart says a failure itself.
      await w.updateRecord(rowId, days, { alert: false })
    } catch (err) {
      setError(t("saveFailed", { error: gristErrorText(err) }))
      setDropped((was) => ({ ...was, days: new Map([...was.days].filter(([, one]) => one !== days)) }))
    }
  }

  // Before Grist sends the rows, there is no telling whether a task has dates.
  if (!w.records) return <WidgetShell><WidgetNote>{g("loading")}</WidgetNote></WidgetShell>

  return (
    <WidgetShell bare>
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3 py-2 text-sm">
        <div className="flex items-baseline gap-2">
          <h1 className="font-medium max-sm:sr-only">{t("title")}</h1>
          <p className="text-xs text-muted-foreground">
            {t("statTasks", { n: tasks.length })}
            {skipped ? ` · ${t("skipped", { n: skipped })}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border p-0.5" role="group" aria-label={t("scale")}>
            {SCALES.map((value) => (
              <Button key={value} variant={scale === value ? "secondary" : "ghost"} size="xs" aria-pressed={scale === value} onClick={() => setScale(value)}>
                {t(value)}
              </Button>
            ))}
          </div>
          <SettingsButton />
        </div>
      </header>

      {error ? (
        <p role="alert" className="px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {tasks.length === 0 ? (
        <WidgetNote>{t("empty")}</WidgetNote>
      ) : (
        <div className="min-h-0 flex-1">
          <GanttProvider range={scale} {...span(tasks)} locale={locale === "fr" ? fr : undefined} labels={labels}>
            <GanttSidebar label={columns.get(sequenceCol ?? colOf("Title") ?? "")?.label ?? ""} durationLabel={t("duration")}>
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
                    return row.kind === "group" ? <GanttFeatureListGroupHeader /> : <GanttFeatureRow features={row.sequence.features} onMove={move} onOpen={openTask} visible={view} />
                  }}
                </GanttVirtualRows>
              </GanttFeatureList>
            </GanttTimeline>
          </GanttProvider>
        </div>
      )}
      {openId !== null ? (
        <RecordSheet
          key={openId}
          title={tasks.find((task) => task.id === openId)?.title ?? t("untitled")}
          rowId={openId}
          columns={table}
          onClose={() => setOpenId(null)}
          onDelete={() => w.table.destroy(openId, { alert: false })}
          t={t}
        />
      ) : null}
    </WidgetShell>
  )
}

export const settings = defineSettings(messages, {
  defaultScale: choice({ label: "defaultScale", hint: "defaultScaleHint", of: SCALES, default: "weekly" }),
  form: formFields({ label: "formTitle", hint: "formHint" }),
})

export const Settings = settingsView(settings)

export const FirstScreen = firstScreen(widget, messages, { Title: "pickTitle", Start: "pickStart", End: "pickEnd" }, guess)
