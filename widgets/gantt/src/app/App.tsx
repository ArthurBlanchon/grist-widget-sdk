import { useCallback, useId, useMemo, useState } from "react"
import { fr } from "date-fns/locale"
import { Calendar, CalendarDays, CalendarRange, Settings as SettingsIcon } from "lucide-react"

import { defineGristWidget, useMessages, useWidgetLanguage } from "grist-widget-sdk"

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
import { NativeSelect, NativeSelectOption } from "@shared/ui/native-select"
import { reportUrl } from "@shared/report-url"
import { formColumns, FormFieldsSettings, readFormFields, useTableColumns } from "@shared/grist/form-settings"
import { RecordSheet } from "@shared/grist/record-sheet"

import { choiceStyles } from "./colors"
import { calendarDay, toGristDay } from "./dates"
import { buildGroups, chartRows, labeled, type Task } from "./groups"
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

type Scale = Extract<Range, "daily" | "weekly" | "monthly">
const SCALES: readonly Scale[] = ["daily", "weekly", "monthly"]

/** The scale the chart opens on: the widget options' `defaultScale`, weeks when unset or unknown. */
export function readDefaultScale(options: Record<string, unknown> | null | undefined): Scale {
  const value = options?.defaultScale
  return SCALES.includes(value as Scale) ? (value as Scale) : "weekly"
}
type UpdateRecord = ReturnType<typeof widget.useGrist>["updateRecord"]

/** What moving or resizing a bar writes: the row's Start and End, as the days the bar now covers. */
export function writeDates(updateRecord: UpdateRecord, rowId: number, startAt: Date, endAt: Date) {
  return updateRecord(rowId, { Start: toGristDay(startAt), End: toGristDay(endAt) })
}

export default function App() {
  const w = widget.useGrist()
  const t = useMessages(messages)
  const locale = useWidgetLanguage()
  // The buttons change the view for now; the configuration sets the scale it opens on.
  const defaultScale = readDefaultScale(w.widgetOptions)
  const [scale, setScale] = useState<Scale>(defaultScale)
  // A new default (the options arrive, or the configuration saves one) moves the view to it.
  const [shownDefault, setShownDefault] = useState<Scale>(defaultScale)
  if (shownDefault !== defaultScale) {
    setShownDefault(defaultScale)
    setScale(defaultScale)
  }
  const [error, setError] = useState<string | null>(null)

  // The table's columns: the Choice colours, from their settings in Grist, and the task form's fields.
  const tableId = w.currentTableId
  // The task open in the side panel: a bar clicked, or Enter or Space on it.
  const [openId, setOpenId] = useState<number | null>(null)
  // Read again each time a task opens: Grist sends a widget only its mapped columns, so a
  // column added or renamed since shows up in the next panel opened.
  const columns = useTableColumns(w.listColumns, tableId, openId)
  const formFields = readFormFields(w.widgetOptions)
  const { setCursorPosition } = w
  const openTask = useCallback(
    (id: string) => {
      const rowId = Number(id)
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

  const { tasks, skipped } = useMemo(() => {
    const raw = new Map((w.records ?? []).map((r) => [r.id, r as Record<string, unknown>]))
    const out: Task[] = []
    let missing = 0
    for (const row of w.mappedRecords ?? []) {
      const start = calendarDay(row.Start)
      const end = calendarDay(row.End)
      if (!start || !end) {
        missing++
        continue
      }
      const r: Record<string, unknown> = raw.get(row.id) ?? {}
      out.push({
        id: row.id,
        title: row.Title?.trim() || t("untitled"),
        start,
        end,
        group: labeled(row.Group, groupCol ? r[`gristHelper_${groupCol}`] : undefined, t("noGroup")),
        sequence: sequenceCol
          ? labeled(row.Sequence, r[`gristHelper_${sequenceCol}`], t("noRow"))
          : { key: `task:${row.id}`, label: row.Title?.trim() || t("untitled") },
        status: typeof row.Status === "string" && row.Status ? row.Status : null,
      })
    }
    return { tasks: out, skipped: missing }
  }, [w.mappedRecords, w.records, groupCol, sequenceCol, t])

  // A task gone from the chart (deleted, or its dates cleared) closes its panel, which doesn't come back with it.
  if (openId !== null && !tasks.some((task) => task.id === openId)) setOpenId(null)

  // Every task is on the chart; only the rows in view are drawn (GanttVirtualRows).
  const groups = useMemo(() => buildGroups(tasks, styles), [tasks, styles])
  const rows = useMemo(() => chartRows(groups), [groups])
  const virtualRows = useMemo<GanttVirtualRow[]>(() => rows.map(({ key, units, gapBefore }) => ({ key, units, gapBefore })), [rows])

  const { updateRecord } = w
  const move = useCallback(
    async (id: string, startAt: Date, endAt: Date | null) => {
      if (!endAt) return
      setError(null)
      try {
        await writeDates(updateRecord, Number(id), startAt, endAt)
      } catch (err) {
        setError(t("saveFailed", { error: err instanceof Error ? err.message : String(err) }))
      }
    },
    [updateRecord, t],
  )

  if (tasks.length === 0) {
    return <p className="m-auto flex h-svh max-w-sm items-center p-6 text-center text-sm text-muted-foreground">{t("empty")}</p>
  }

  // The counts cover every task, the ones not shown included.
  const sequenceCount = new Set(tasks.map((task) => `${task.group.key}\u0000${task.sequence.key}`)).size
  const groupCount = new Set(tasks.map((task) => task.group.key)).size

  return (
    <main className="flex h-svh min-h-0 flex-col bg-background text-foreground">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b px-4 py-2 text-sm">
        <div>
          <h1 className="font-medium">{t("title")}</h1>
          <p className="text-xs text-muted-foreground">
            {t("stats", { tasks: t("statTasks", { n: tasks.length }), rows: t("statRows", { n: sequenceCount }), groups: t("statGroups", { n: groupCount }) })}
            {skipped ? ` · ${t("skipped", { n: skipped })}` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border p-1" role="group" aria-label={t("scale")}>
            {(
              [
                ["daily", CalendarDays, t("daily")],
                ["weekly", CalendarRange, t("weekly")],
                ["monthly", Calendar, t("monthly")],
              ] as const
            ).map(([value, Icon, label]) => (
              <Button key={value} variant={scale === value ? "secondary" : "ghost"} size="icon-sm" aria-pressed={scale === value} title={label} onClick={() => setScale(value)}>
                <Icon aria-hidden />
                <span className="sr-only">{label}</span>
              </Button>
            ))}
          </div>
          {w.readOnly ? null : (
            <Button variant="ghost" size="icon-sm" title={t("settings")} aria-expanded={w.configurationOpen} onClick={w.openConfiguration}>
              <SettingsIcon aria-hidden />
              <span className="sr-only">{t("settings")}</span>
            </Button>
          )}
        </div>
      </header>


      {error ? (
        <p role="alert" className="px-4 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <div className="min-h-0 flex-1 p-2">
        <GanttProvider key={scale} className="h-full" range={scale} locale={locale === "fr" ? fr : undefined} labels={{ move: t("moveBar"), start: t("startOf"), end: t("endOf") }}>
          <GanttSidebar label={t("tasks")} durationLabel={t("duration")}>
            <GanttVirtualRows rows={virtualRows}>
              {(i) => {
                const row = rows[i]!
                return row.kind === "group" ? (
                  <GanttSidebarGroupHeader name={row.group.name} />
                ) : (
                  <GanttSidebarItem feature={row.sequence.sidebarFeature} rowCount={row.sequence.rowCount} showTopDivider={!row.first} />
                )
              }}
            </GanttVirtualRows>
          </GanttSidebar>
          <GanttTimeline>
            <GanttHeader />
            <GanttFeatureList>
              <GanttVirtualRows rows={virtualRows}>
                {(i, view) => {
                  const row = rows[i]!
                  return row.kind === "group" ? (
                    <GanttFeatureListGroupHeader />
                  ) : (
                    <GanttFeatureRow features={row.sequence.features} onMove={move} onOpen={openTask} showTopDivider={!row.first} visible={view}>
                      {(feature) => <p className="min-w-0 flex-1 truncate text-xs">{feature.name}</p>}
                    </GanttFeatureRow>
                  )
                }}
              </GanttVirtualRows>
            </GanttFeatureList>
            <GanttToday />
          </GanttTimeline>
        </GanttProvider>
      </div>
      {openId !== null ? (
        <RecordSheet
          key={openId}
          idPrefix="task-field"
          title={tasks.find((task) => task.id === openId)?.title ?? t("untitled")}
          rowId={openId}
          tableId={tableId}
          columns={formColumns(columns, formFields)}
          readOnly={w.readOnly}
          fetchRows={w.fetchRows}
          version={w.records}
          onClose={() => setOpenId(null)}
          onSave={(cells) => w.table.update({ id: openId, fields: cells })}
          onDelete={() => w.table.destroy(openId)}
          t={t}
        />
      ) : null}
    </main>
  )
}

/**
 * The Gantt's settings, drawn in the SDK's Settings view (mountGristWidget):
 * Grist's "Open configuration" and the chart's settings icon open it, and
 * it says to click Grist's Save while the new options are a draft. A choice
 * applies at once.
 */
export function Settings() {
  const w = widget.useGrist()
  const t = useMessages(messages)
  const id = useId()
  const [error, setError] = useState<string | null>(null)
  const defaultScale = readDefaultScale(w.widgetOptions)
  const formFields = readFormFields(w.widgetOptions)
  const columns = useTableColumns(w.listColumns, w.currentTableId)
  const locked = w.readOnly || w.optionsIssue !== null

  async function save(patch: Record<string, unknown>) {
    setError(null)
    try {
      await w.patchWidgetOptions(patch)
    } catch (err) {
      setError(t("saveSettingsFailed", { error: err instanceof Error ? err.message : String(err) }))
    }
  }

  return (
    <div className="flex max-w-xs flex-col gap-1 text-sm">
      <label htmlFor={`${id}-scale`} className="font-medium">
        {t("defaultScale")}
      </label>
      <NativeSelect
        id={`${id}-scale`}
        aria-describedby={`${id}-hint`}
        value={defaultScale}
        disabled={locked}
        onChange={(e) => void save({ defaultScale: e.target.value as Scale })}
      >
        {SCALES.map((value) => (
          <NativeSelectOption key={value} value={value}>
            {t(value)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <span id={`${id}-hint`} className="text-xs text-muted-foreground">
        {t("defaultScaleHint")}
      </span>
      <FormFieldsSettings id={id} columns={columns} fields={formFields} disabled={locked} save={(patch) => void save(patch)} t={t} />
      {error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
