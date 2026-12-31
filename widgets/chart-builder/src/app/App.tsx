import { useEffect, useMemo, useState } from "react"

import { defineGristWidget, gristCellText, gristDocumentSettings, useMessages, useWidgetLanguage, type GristColumnInfo } from "grist-widget-sdk"

import { cellValues, FilterBar, findIn, noFind, parseFind, SearchAndFilter, useRemembered, type FindField } from "@shared/grist/find"
import { findMessages } from "@shared/grist/find-messages"
import { firstScreen } from "@shared/grist/first-screen"
import { guess } from "./guess"
import { LOCALES } from "@shared/i18n"
import { reportUrl } from "@shared/report-url"
import { ChartView } from "@shared/grist/chart-view"
import { SlideButton } from "@shared/grist/slide"
import { chartMessages } from "@shared/grist/chart-messages"
import { NotCounted, textsOf } from "@shared/grist/not-counted"
import { AGGREGATES, KINDS, groupRows, totalsOf } from "@shared/grist/series"
import { choice, defineSettings } from "@shared/grist/settings"
import { SettingsButton, settingsView } from "@shared/grist/settings-view"
import { WidgetHeader, WidgetNote, WidgetShell, WidgetSkeleton } from "@shared/grist/shell"
import { isSummaryTable } from "@shared/grist/summary-table"

import { messages } from "./messages"

export const widget = defineGristWidget({
  title: "Chart builder",
  description: "Bar, line, area, pie, radar or combined charts of a table, grouped by a column, in the theme's colours.",
  reportUrl: reportUrl(),
  languages: LOCALES,
  requiredAccess: "read table",
  allowSelectBy: true,
  // Reading the columns' labels is refused below full access, as expected; a cell without a value is said over the chart.
  suppressAlerts: ["access-insufficient", "cell-issues"],
  // Options carry their version (ADR 0017): version 1, read as before.
  optionsVersion: 1,
  columns: [
    { name: "Label", title: "Group by (the chart's categories)" },
    { name: "Values", type: "Numeric,Int", allowMultiple: true, title: "Numbers to chart (a series each)" },
  ],
})

export const settings = defineSettings(messages, {
  chart: choice({ label: "kind", of: KINDS, default: "bar" }),
  aggregate: choice({ label: "aggregate", of: AGGREGATES, default: "sum" }),
})

export const Settings = settingsView(settings)

/** What a chart takes to be drawn for good (Recharts' animation), in milliseconds. */
const SLIDE_SETTLES = 1800

export const FirstScreen = firstScreen(widget, messages, { Label: "pickLabel", Values: "pickValues" }, guess)

export default function App() {
  const w = widget.useGrist()
  const t = useMessages(messages)
  const g = useMessages(chartMessages)
  const locale = useWidgetLanguage()
  const { chart: kind, aggregate: fn } = settings.read(w.widgetOptions)

  // The mapped columns' labels and number formats: Grist's with full access, else those
  // kept the last time the widget had it. Without them, their ids, which Grist makes from the labels.
  const mappedValues = w.mappings.Values
  const valueCols = Array.isArray(mappedValues) ? mappedValues : mappedValues ? [mappedValues] : []
  const seriesCount = valueCols.length
  const [columns, setColumns] = useState<ReadonlyMap<string, GristColumnInfo>>(new Map())
  const { listColumns } = w
  const tableId = w.currentTableId
  useEffect(() => {
    if (!tableId) return
    let live = true
    listColumns(tableId).then(
      (cols) => live && setColumns(new Map(cols.map((c) => [c.colId, c]))),
      () => undefined,
    )
    return () => {
      live = false
    }
  }, [listColumns, tableId])

  // Nobody should read an average or a count as a total: the series says it, wherever its name is.
  const computed = fn === "sum" ? "" : `, ${t(fn).toLocaleLowerCase(locale)}`
  const plain = useMemo(() => {
    const [number, small] = [new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }), new Intl.NumberFormat(locale, { maximumSignificantDigits: 3 })]
    return (value: number) => (Math.abs(value) < 1 ? small : number).format(value)
  }, [locale])
  const currency = gristDocumentSettings()?.currency
  /** Writes a number as its column does. One without a format, or a count of its cells, as a number to read. */
  const writer = (col: string, axis = {}) => {
    const { type, widgetOptions = {} } = columns.get(col) ?? {}
    const { numMode, decimals, maxDecimals, numSign } = widgetOptions
    if (fn === "count" || !(numMode || numSign || decimals != null || maxDecimals != null)) return plain
    const as = { type, widgetOptions: { ...widgetOptions, numMode: numMode || "decimal", ...axis } }
    return (value: number) => gristCellText({ kind: "number", value }, as, { locale, currency }).trim()
  }
  // The axis has the format its series share, without decimals that say nothing.
  const axes = valueCols.map((col) => writer(col, { decimals: 0, maxDecimals: 10 }))
  const text = new Set(axes.map((write) => write(1234))).size === 1 ? axes[0]! : plain
  const series = valueCols.map((col, i) => ({ key: `s${i}`, name: (columns.get(col)?.label?.trim() || col.replaceAll("_", " ")) + computed, text: writer(col) }))
  const labelCol = typeof w.mappings.Label === "string" ? w.mappings.Label : ""
  /** The categories' column, as the document names it: what a slide says its numbers are by. */
  const labelName = columns.get(labelCol)?.label?.trim() || labelCol.replaceAll("_", " ")
  // The React compiler memoizes this; the rows are a section's, so it stays light.
  // The person's own search and filters, on the rows before they are grouped: the chart is of those they let through.
  const f = useMessages(findMessages)
  const all = w.mappedRecords ?? []
  const [find, setFind] = useRemembered(tableId ? `grist-widgets/chart-builder/find/${tableId}` : null, parseFind, noFind)
  const others = new Map((w.records ?? []).map((r) => [r.id, r.cells]))
  const shownCols = Object.keys(w.records?.[0]?.cells ?? {})
  const fields: FindField[] = [
    // Below full access Grist doesn't say what the categories' column is: a date by its cells, else values to choose among.
    { colId: labelCol, label: labelName, column: columns.get(labelCol) ?? { colId: labelCol, type: all.some((r) => r.cells.Label.kind === "date" || r.cells.Label.kind === "datetime") ? "Date" : "Choice" } },
    ...shownCols.flatMap((colId) => (colId !== labelCol && columns.has(colId) ? [{ colId, label: columns.get(colId)!.label?.trim() || colId, column: columns.get(colId) }] : [])),
  ]
  const { matches, ...found } = findIn(find, all, {
    fields: labelCol ? fields : [],
    valuesOf: (r, colId) => cellValues(colId === labelCol ? r.cells.Label : others.get(r.id)?.[colId]),
    textOf: (r) => gristCellText(r.cells.Label, columns.get(labelCol)),
  })
  const rows = (found.filtering ? all.filter(matches) : all).map((r) => ({ id: r.id, label: r.cells.Label, values: r.cells.Values }))
  const groups = groupRows(rows, fn, g, kind)
  const data = totalsOf(groups, seriesCount, fn)
  // Their category has the name Grist shows ("#DIV/0!"), which "Other" can hide.
  const unnamed = rows.flatMap(({ label }) => (label.kind === "error" || label.kind === "hidden" || label.kind === "pending" ? label : []))

  // The category whose rows alone the linked views show, by what stays its own through an edit. It falls with it.
  const [chosen, setChosen] = useState<string | null>(null)
  const [chosenLabel = null, chosenRows] = groups.find(([label, , key = label]) => key === chosen) ?? []
  if (chosen !== null && !chosenRows) setChosen(null)
  const choose = (label: string) => setChosen(label === chosenLabel ? null : (groups.find((group) => group[0] === label)?.[2] ?? label))
  // As text: the same rows, read again, aren't sent again. Sent at load too: Grist keeps the last ones while the page changes.
  const ids = JSON.stringify(chosenRows?.map((r) => r.id) ?? null)
  const { setLinkedRowSelection } = w
  useEffect(() => void setLinkedRowSelection(JSON.parse(ids) as number[] | null), [setLinkedRowSelection, ids])
  useEffect(() => {
    if (chosen === null) return
    const giveBack = (e: KeyboardEvent) => e.key === "Escape" && setChosen(null)
    window.addEventListener("keydown", giveBack)
    return () => window.removeEventListener("keydown", giveBack)
  }, [chosen])

  return (
    <WidgetShell bare>
      {/* The page's header, as the Gantt's and the board's: the title, then the slide and the settings. */}
      <WidgetHeader title={t("title")} count={found.filtering ? f("shownOf", { shown: rows.length, n: all.length }) : null}>
        {w.mappedRecords ? <SearchAndFilter found={found} find={find} onChange={setFind} /> : null}
        {data.length && series.length ? (
          <SlideButton title={series.map((one) => one.name).join(", ")} about={labelName} settle={SLIDE_SETTLES}>
            {() => <ChartView kind={kind} data={data} series={series} text={text} className="min-h-0 w-full flex-1" />}
          </SlideButton>
        ) : null}
        <SettingsButton />
      </WidgetHeader>
      <FilterBar found={found} find={find} onChange={setFind} className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b px-3 py-2" />
      <div className="flex min-h-0 flex-1 flex-col gap-3 p-3">
        <NotCounted cells={rows.flatMap((r) => r.values)} />
        {unnamed.length ? (
          <p role="status" className="text-xs text-muted-foreground">
            {t("unnamed", { n: unnamed.length, cells: textsOf(unnamed) })}
          </p>
        ) : null}
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Before Grist sends the rows, nothing says the table has none. */}
          {!w.mappedRecords ? <WidgetSkeleton shape="chart" /> : data.length === 0 || series.length === 0 ? <WidgetNote>{found.filtering ? f("noMatch") : t("empty")}</WidgetNote> : <ChartView kind={kind} data={data} series={series} text={text} choice={tableId === null || isSummaryTable(tableId) ? undefined : { chosen: chosenLabel, choose }} className="min-h-0 w-full flex-1" />}
        </div>
        {/* A pie's legend is its slices: nothing else names its series. */}
        {kind === "pie" && computed && series[0] ? <p className="text-center text-xs">{series[0].name}</p> : null}
      </div>
    </WidgetShell>
  )
}
