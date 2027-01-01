import { useEffect, useMemo, useState } from "react"
import { createPortal } from "react-dom"

import { defineGristWidget, gristCellText, gristDocumentSettings, readGristCell, useMessages, useWidgetLanguage, type GristCell, type GristColumnInfo } from "grist-widget-sdk"

import { cellValues, FilterBar, findIn, noFind, parseFind, SearchAndFilter, useRemembered, type FindField } from "@shared/grist/find"
import { findMessages } from "@shared/grist/find-messages"
import { firstScreen } from "@shared/grist/first-screen"
import { guess } from "./guess"
import { LOCALES } from "@shared/i18n"
import { reportUrl } from "@shared/report-url"
import { ColumnPick, ColumnPicks } from "@shared/grist/column-pick"
import { ChartView, ScatterView, type Choice } from "@shared/grist/chart-view"
import { SlideButton } from "@shared/grist/slide"
import { chartMessages } from "@shared/grist/chart-messages"
import { NotCounted, textsOf } from "@shared/grist/not-counted"
import { AGGREGATES, KINDS, chartColour, groupRows, roundDomain, seriesBy, sharedDomain, totalOf, totalsOf, type Aggregate } from "@shared/grist/series"
import { choice, defineSettings } from "@shared/grist/settings"
import { SettingsButton, settingsView } from "@shared/grist/settings-view"
import { cn } from "@shared/lib/utils"
import { NativeSelect, NativeSelectOption } from "@shared/ui/native-select"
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
    { name: "Series", optional: true, allowMultiple: true, title: "Other columns the chart's menus can group by" },
  ],
})

export const settings = defineSettings(messages, {
  chart: choice({ label: "kind", of: KINDS, default: "bar" }),
  aggregate: choice({ label: "aggregate", of: AGGREGATES, default: "sum" }),
})

const SavedSettings = settingsView(settings)

/** Every row of the table with every column, by its id: what full access lets the menus offer. Null below it. */
function useWhole({ fetchRows, currentTableId: tableId, records }: Pick<ReturnType<typeof widget.useGrist>, "fetchRows" | "currentTableId" | "records">) {
  const [whole, setWhole] = useState<ReadonlyMap<number, Readonly<Record<string, GristCell>>> | null>(null)
  useEffect(() => {
    if (!tableId) return
    let live = true
    fetchRows(tableId).then(
      (rows) => live && setWhole(new Map(rows.map((r) => [r.id, r.cells]))),
      () => live && setWhole(null),
    )
    return () => {
      live = false
    }
  }, [fetchRows, tableId, records])
  return whole
}

/** What the chart's menus offer, for the chart and for its settings: the mapped columns, or with full access every column of the table. */
function useMenus() {
  const w = widget.useGrist()
  const t = useMessages(messages)
  const locale = useWidgetLanguage()
  // The mapped columns' labels and number formats: Grist's with full access, else those
  // kept the last time the widget had it. Without them, their ids, which Grist makes from the labels.
  const mappedValues = w.mappings.Values
  const valueCols = Array.isArray(mappedValues) ? mappedValues : mappedValues ? [mappedValues] : []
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
  const nameOfCol = (col: string) => columns.get(col)?.label?.trim() || col.replaceAll("_", " ")

  const labelCol = typeof w.mappings.Label === "string" ? w.mappings.Label : ""
  // What can make the categories or split the chart: the columns mapped for either, which are all the widget reads of the table below full access.
  const mappedSeries = w.mappings.Series
  const seriesCols = Array.isArray(mappedSeries) ? mappedSeries : mappedSeries ? [mappedSeries] : []
  /** A column's choices in the order Grist has them, where it says them: its values are charted in that order. */
  const choicesOf = (col: string) => {
    const { choices } = columns.get(col)?.widgetOptions ?? {}
    return Array.isArray(choices) ? choices.filter((one): one is string => typeof one === "string") : undefined
  }
  // With full access, every column of the table, read whole: the numbers are measures, the others make groups.
  const whole = useWhole(w)
  const tableCols = whole && columns.size ? [...columns.values()].filter((one) => one.type && one.type !== "Attachments" && one.type !== "ManualSortPos") : []
  const isNumber = (one: GristColumnInfo) => one.type === "Numeric" || one.type === "Int"
  const pool = [...new Set([labelCol, ...seriesCols, ...tableCols.filter((one) => !isNumber(one)).map((one) => one.colId)])].filter(Boolean).map((col) => ({ colId: col, label: nameOfCol(col) }))
  const ranked = tableCols.filter((one) => one.type === "Choice" && choicesOf(one.colId)?.length).map((one) => one.colId)
  const numberCols = [...new Set([...valueCols, ...tableCols.filter(isNumber).map((one) => one.colId)])]
  const list = new Intl.ListFormat(locale, { type: "conjunction" })
  const everyName = valueCols.length > 3 ? t("andMore", { names: valueCols.slice(0, 2).map(nameOfCol).join(", "), n: valueCols.length - 2 }) : list.format(valueCols.map(nameOfCol))
  const measures = [
    { colId: "count", label: t("count") },
    // A choice has an order, and no sum: the lowest or the highest of a group's, on an axis of the column's choices.
    ...MEASURES.flatMap((fn) => [...numberCols, ...(fn === "min" || fn === "max" ? ranked : [])].map((col) => ({ colId: `${fn}:${col}`, label: t(/^[aeiouyh]/i.test(nameOfCol(col).normalize("NFD")) ? "ofVowel" : "ofColumn", { fn: t(fn), column: nameOfCol(col) }) }))),
  ]
  return { w, t, locale, valueCols, columns, tableId, nameOfCol, labelCol, seriesCols, choicesOf, whole, pool, ranked, numberCols, everyName, measures }
}

/** A menu's start for everyone, in the widget's options: a column's id, a measure, "" for none. */
const STARTS = ["seriesBy", "measure", "facet", "x"] as const
const startOf = (options: Record<string, unknown> | null | undefined, name: (typeof STARTS)[number]) => (typeof options?.[name] === "string" ? (options[name] as string) : null)

/** The settings, and what full access would add: asked for there, never by itself. */
export function Settings() {
  const { w, t, whole, pool, measures, everyName, valueCols, labelCol } = useMenus()
  const full = whole !== null
  const none = { colId: "", label: t("noSeries") }
  // Where each menu above the chart starts, for everyone: a person's own pick, in their browser, comes over it.
  const starts = {
    seriesBy: [none, ...pool],
    measure: [...(valueCols.length > 1 ? [{ colId: "", label: everyName }] : []), ...measures],
    facet: [none, ...pool],
    x: pool,
  }
  return (
    <div className="flex max-w-md flex-col gap-3 text-sm">
      <SavedSettings />
      <section className="flex flex-col gap-2 border-t pt-3">
        <h2 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{t("starts")}</h2>
        {STARTS.map((name) => (
          <label key={name} className="flex min-h-7 flex-wrap items-center gap-x-2">
            <span className="min-w-0 flex-1">{t(`start_${name}`)}</span>
            <span className="w-1/2">
              <NativeSelect disabled={w.readOnly} value={startOf(w.widgetOptions, name) ?? (name === "x" ? labelCol : "")} onChange={(e) => void w.patchWidgetOptions({ [name]: e.target.value || undefined }).catch(() => undefined)}>
                {starts[name].map((one) => (
                  <NativeSelectOption key={one.colId} value={one.colId}>
                    {one.label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </span>
          </label>
        ))}
      </section>
      <p role="note" className="border-t pt-3 text-xs text-muted-foreground">
        {t(full ? "accessFull" : "accessAsk")}
      </p>
    </div>
  )
}

/** What a chart takes to be drawn for good (Recharts' animation), in milliseconds. */
const SLIDE_SETTLES = 1800

/** A menu's choice, a person's own: a column's id, "" for none said, null for nothing said yet. */
const parsePick = (saved: unknown) => (typeof saved === "string" ? saved : null)
const noPick = (value: string | null) => value === null
/** A series' cell in the columns it has no number in. */
const NO_NUMBER = readGristCell(null)
/** A row, counted. */
const ONE = readGristCell(1)
/** What a measure makes of a column's numbers, in its menu's order; the rows' count is before them. */
const MEASURES: readonly Aggregate[] = ["sum", "average", "min", "max"]
/** The columns of a grid of `count` small charts where `most` fit side by side: as few rows as that takes, each as full as the others (4 are 2 and 2, never 3 and 1). */
export const columnsFor = (count: number, most: number) => Math.ceil(count / Math.ceil(count / most))
/** The grid's columns at each width, in classes Tailwind can read. */
const COLUMNS = {
  sm: ["", "sm:grid-cols-1", "sm:grid-cols-2"],
  lg: ["", "lg:grid-cols-1", "lg:grid-cols-2", "lg:grid-cols-3"],
  xl: ["", "xl:grid-cols-1", "xl:grid-cols-2", "xl:grid-cols-3", "xl:grid-cols-4"],
} as const
/** The points a scatter of rows draws at most. */
const MAX_DOTS = 1000

export const FirstScreen = firstScreen(widget, messages, { Label: "pickLabel", Values: "pickValues" }, guess)

export default function App() {
  const { w, t, locale, valueCols, columns, tableId, nameOfCol, labelCol, seriesCols, choicesOf, whole, pool, ranked, numberCols, everyName, measures } = useMenus()
  const g = useMessages(chartMessages)
  const { chart: start, aggregate: saved } = settings.read(w.widgetOptions)

  // "Group Y [series] / [measure]" and "Group X [categories]": a person's own, kept in their browser as the Gantt's
  // and the board's menus are. The mapped categories and the settings' total are everyone's start.
  const mine = (name: string) => (tableId ? `grist-widgets${location.pathname}pick/${tableId}/${name}` : null)
  // The kind of chart, beside the title: the settings' is everyone's start.
  const [pickedKind, setKind] = useRemembered(mine("kind"), parsePick, noPick)
  const kind = KINDS.find((one) => one === pickedKind) ?? start
  const [beside, setBeside] = useState<HTMLDivElement | null>(null)
  const [own_seriesBy, setBy] = useRemembered(mine("seriesBy"), parsePick, noPick)
  const pickedBy = own_seriesBy ?? startOf(w.widgetOptions, "seriesBy")
  const [own_x, setX] = useRemembered(mine("x"), parsePick, noPick)
  const pickedX = own_x ?? startOf(w.widgetOptions, "x")
  const [own_facet, setFacet] = useRemembered(mine("facet"), parsePick, noPick)
  const pickedFacet = own_facet ?? startOf(w.widgetOptions, "facet")
  const [pickedMeasureX, setMeasureX] = useRemembered(mine("measureX"), parsePick, noPick)
  const [own_measure, setMeasure] = useRemembered(mine("measure"), parsePick, noPick)
  const pickedMeasure = own_measure ?? startOf(w.widgetOptions, "measure")
  const x = pool.find((one) => one.colId === pickedX)?.colId ?? labelCol
  // A pie's colours are its categories: nothing is left to tell series apart.
  const by = kind === "pie" ? null : (pool.find((one) => one.colId === pickedBy && one.colId !== x)?.colId ?? null)
  // A small chart for each value of a column, side by side: the same categories, series and scale in each.
  const facet = pool.find((one) => one.colId === pickedFacet && one.colId !== x && one.colId !== by)?.colId ?? null
  // The measure: the rows' count, or what a calculation makes of one mapped number. Unsplit and unpicked, every mapped number, as the settings total them.
  const [, pickedFn, pickedCol] = /^(\w+):(.+)$/.exec(pickedMeasure ?? "") ?? []
  const rowCount = pickedMeasure === "count"
  const one = MEASURES.find((fn) => fn === pickedFn) && (numberCols.includes(pickedCol!) || ((pickedFn === "min" || pickedFn === "max") && ranked.includes(pickedCol!))) ? { fn: pickedFn as Aggregate, col: pickedCol! } : null
  const every = !rowCount && !one && !by && kind !== "pie" && kind !== "scatter" && valueCols.length > 1
  // Every mapped number stays in the menu under their names, to come back to: "Days, Budget and Load", two then how many more past three.
  const canBeEvery = !by && kind !== "pie" && kind !== "scatter" && valueCols.length > 1
  const fn = rowCount ? "sum" : (one?.fn ?? saved)
  const value = rowCount || every ? null : (one?.col ?? valueCols[0] ?? null)
  const charted = every ? valueCols : value === null ? [] : [value]
  const measure = rowCount || (!one && !every && saved === "count") ? "count" : value === null ? null : `${fn}:${value}`
  /** A row's cell in a column of the pool, or in a number's. */
  type Mapped = { id: number; cells: { Label: GristCell; Values: readonly GristCell[]; Series?: readonly GristCell[] } }
  const cellIn = (r: Mapped, col: string) => (col === labelCol ? r.cells.Label : (r.cells.Series?.[seriesCols.indexOf(col)] ?? whole?.get(r.id)?.[col] ?? NO_NUMBER))
  const numberIn = (r: Mapped, col: string) => {
    const cell = r.cells.Values[valueCols.indexOf(col)] ?? whole?.get(r.id)?.[col] ?? NO_NUMBER
    if (!ranked.includes(col)) return cell
    // A choice is charted by its place among its column's.
    const at = cell.kind === "text" ? choicesOf(col)!.indexOf(cell.value) : -1
    return at < 0 ? NO_NUMBER : readGristCell(at)
  }
  /** The choices a measure's axis has, one at each step, when the measure is a choice's. */
  const steps = value !== null && ranked.includes(value) ? choicesOf(value)! : null

  // Nobody should read an average or a count as a total: the series says it, wherever its name is.
  const computed = fn === "sum" ? "" : `, ${t(fn).toLocaleLowerCase(locale)}`
  const plain = useMemo(() => {
    const [number, small] = [new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }), new Intl.NumberFormat(locale, { maximumSignificantDigits: 3 })]
    return (value: number) => (Math.abs(value) < 1 ? small : number).format(value)
  }, [locale])
  const currency = gristDocumentSettings()?.currency
  /** Writes a number as its column does. One without a format, or a count of its cells, as a number to read. */
  const writer = (col: string, axis = {}) => {
    if (ranked.includes(col)) return (value: number) => choicesOf(col)![Math.round(value)] ?? ""
    const { type, widgetOptions = {} } = columns.get(col) ?? {}
    const { numMode, decimals, maxDecimals, numSign } = widgetOptions
    if (fn === "count" || !(numMode || numSign || decimals != null || maxDecimals != null)) return plain
    const as = { type, widgetOptions: { ...widgetOptions, numMode: numMode || "decimal", ...axis } }
    return (value: number) => gristCellText({ kind: "number", value }, as, { locale, currency }).trim()
  }
  // The axis has the format its series share, without decimals that say nothing.
  const axes = rowCount ? [plain] : charted.map((col) => writer(col, { decimals: 0, maxDecimals: 10 }))
  const text = axes[0] && new Set(axes.map((write) => write(1234))).size === 1 ? axes[0] : plain
  /** The categories' column, as the document names it: what a slide says its numbers are by. */
  const labelName = nameOfCol(labelCol)
  const xName = nameOfCol(x)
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
  const shown = found.filtering ? all.filter(matches) : all
  const numbers = shown.map((r) => (rowCount ? [ONE] : every ? r.cells.Values : [numberIn(r, value!)]))
  const split = by ? seriesBy(shown.map((r) => cellIn(r, by)), g, choicesOf(by)) : null
  // Split, a row's number is its series', and the other series have none from it.
  const rows = shown.map((r, n) => ({ id: r.id, label: cellIn(r, x), values: split ? split.names.map((_, i) => (i === split.at[n] ? numbers[n]![0]! : NO_NUMBER)) : numbers[n]! }))
  const write = rowCount ? plain : writer(value ?? "")
  const series = split
    ? split.names.map((name, i) => ({ key: `s${i}`, name: rowCount ? name : name + computed, text: write }))
    : rowCount
      ? [{ key: "s0", name: t("count"), text: plain }]
      : charted.map((col, i) => ({ key: `s${i}`, name: nameOfCol(col) + computed, text: writer(col) }))
  /** What the chart is of, over a slide: its numbers' columns, and how they are totalled. */
  const of = rowCount ? t("count") : charted.map((col) => nameOfCol(col) + computed).join(", ")
  const groups = groupRows(rows, fn, g, kind, choicesOf(x))
  const data = totalsOf(groups, series.length, fn)
  const panels = facet ? seriesBy(shown.map((r) => cellIn(r, facet)), g, choicesOf(facet)) : null
  const panelOf = new Map(shown.map((r, n) => [r.id, panels?.at[n]]))
  const facets = panels?.names.map((name, p) => ({ name, data: totalsOf(groups.map(([label, of, key]) => [label, of.filter((r) => panelOf.get(r.id) === p), key] as const), series.length, fn) }))
  // A scatter: a point for each series, or for each row without one, by a measure on each axis.
  const [, fnX, colX] = /^(\w+):(.+)$/.exec(pickedMeasureX ?? "") ?? []
  const across = pickedMeasureX === "count" ? { fn: "sum" as Aggregate, col: null } : MEASURES.find((one) => one === fnX) && measures.some((one) => one.colId === pickedMeasureX) ? { fn: fnX as Aggregate, col: colX! } : { fn: saved === "count" ? ("sum" as Aggregate) : saved, col: valueCols.find((col) => col !== value) ?? valueCols[0] ?? null }
  const measureX = across.col === null ? "count" : `${across.fn}:${across.col}`
  const acrossSteps = across.col !== null && ranked.includes(across.col) ? choicesOf(across.col)! : null
  const dotsOf = (ns: readonly number[]) => {
    const up = (n: number) => numbers[n]![0] ?? NO_NUMBER
    const right = (n: number) => (across.col === null ? ONE : numberIn(shown[n]!, across.col))
    if (split) return split.names.flatMap((name, i) => {
      const of = ns.filter((n) => split.at[n] === i)
      const [x, y] = [totalOf(of.map(right), across.fn), totalOf(of.map(up), fn)]
      return !of.length || x === null || y === null ? [] : [{ name, x, y, colour: chartColour(i) }]
    })
    return ns.slice(0, MAX_DOTS).flatMap((n) => {
      const [x, y] = [right(n), up(n)]
      return x.kind === "number" && y.kind === "number" ? [{ name: gristCellText(shown[n]!.cells.Label, columns.get(labelCol)), x: x.value, y: y.value, colour: chartColour(0) }] : []
    })
  }
  const everyRow = shown.map((_, n) => n)
  const plots = kind !== "scatter" ? null : panels ? panels.names.map((name, p) => ({ name, dots: dotsOf(everyRow.filter((n) => panels.at[n] === p)) })) : [{ name: "", dots: dotsOf(everyRow) }]
  const dotAxis = (col: string | null, fn: Aggregate, of: readonly string[] | null, values: readonly number[]) => ({
    name: col === null ? t("count") : nameOfCol(col) + (fn === "sum" ? "" : `, ${t(fn).toLocaleLowerCase(locale)}`),
    text: col === null ? plain : writer(col),
    // Alone, a chart finds its own axis; several share one.
    domain: of ? ([0, of.length - 1] as const) : panels ? roundDomain(values) : undefined,
    ticks: of?.map((_, i) => i),
  })
  const dotAxes = plots && { x: dotAxis(across.col, across.fn, acrossSteps, plots.flatMap((one) => one.dots.map((dot) => dot.x))), y: dotAxis(rowCount ? null : value, fn, steps, plots.flatMap((one) => one.dots.map((dot) => dot.y))) }
  const undrawn = plots && !split ? Math.max(0, shown.length - MAX_DOTS) : 0
  const ticks = steps?.map((_, i) => i)
  const domain = steps ? ([0, steps.length - 1] as const) : facets && kind !== "pie" && kind !== "radar" && kind !== "table" ? sharedDomain(facets.map((one) => one.data), series.length, kind === "stacked") : undefined
  /** The chart, or its small charts in a grid under one legend: on the page, and on a slide. */
  const drawing = (choice?: Choice) =>
    facets ? (
      <div className="flex min-h-0 w-full flex-1 flex-col gap-2">
        <div data-facets className={cn("grid min-h-0 flex-1 auto-rows-fr grid-cols-1 gap-3 overflow-auto", COLUMNS.sm[columnsFor(facets.length, 2)], COLUMNS.lg[columnsFor(facets.length, 3)], COLUMNS.xl[columnsFor(facets.length, 4)])}>
          {facets.map((one, p) => (
            <figure key={one.name} className="flex min-h-44 min-w-0 flex-col gap-1">
              <figcaption className="truncate text-xs font-medium">{one.name}</figcaption>
              {plots ? <ScatterView dots={plots[p]!.dots} {...dotAxes!} legend={false} className="min-h-0 w-full flex-1" /> : <ChartView kind={kind} data={one.data} series={series} text={text} domain={domain} ticks={ticks} legend={kind === "pie"} choice={choice} className="min-h-0 w-full flex-1" />}
            </figure>
          ))}
        </div>
        {kind === "pie" || kind === "table" || (plots && !split) ? null : (
          <ul aria-hidden className="flex shrink-0 flex-wrap justify-center gap-x-4 gap-y-1 px-8 text-xs">
            {series.map((one, i) => (
              <li key={one.key} className="flex min-w-0 items-center gap-1.5">
                <span className="size-2 shrink-0 rounded-xs" style={{ background: chartColour(i) }} />
                <span className="truncate">{one.name}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    ) : plots ? (
      <ScatterView dots={plots[0]!.dots} {...dotAxes!} className="min-h-0 w-full flex-1" />
    ) : (
      <ChartView kind={kind} data={data} series={series} text={text} domain={domain} ticks={ticks} choice={choice} className="min-h-0 w-full flex-1" />
    )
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
      <WidgetHeader title={t("title")} besideRef={setBeside} count={found.filtering ? f("shownOf", { shown: rows.length, n: all.length }) : null}>
        {w.mappedRecords ? <SearchAndFilter found={found} find={find} onChange={setFind} /> : null}
        {data.length && series.length ? (
          <SlideButton title={of} about={[xName, ...(split ? [nameOfCol(by!)] : []), ...(facet ? [nameOfCol(facet)] : [])].join(", ")} settle={SLIDE_SETTLES}>
            {() => drawing()}
          </SlideButton>
        ) : null}
        <SettingsButton />
      </WidgetHeader>
      {beside ? createPortal(<ColumnPick quiet label={t("format")} colId={kind} columns={KINDS.map((one) => ({ colId: one, label: t(one) }))} pick={(to) => setKind(to ?? "")} />, beside) : null}
      <FilterBar found={found} find={find} onChange={setFind} className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b px-3 py-2" />
      <div className="flex min-h-0 flex-1 flex-col gap-3 p-3">
        {/* What the chart is of, as the Gantt's and the board's menus say it: its series, its number, then how rows make one. */}
        {w.mappedRecords && valueCols.length ? (
          <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1.5">
            <ColumnPicks label={t("groupY")}>
              {kind === "pie" ? null : <ColumnPick quiet label={t("series")} none={t("noSeries")} colId={by} columns={pool.filter((one) => one.colId !== x && one.colId !== facet)} pick={(to) => setBy(to ?? "")} />}
              <ColumnPick quiet label={t("measure")} none={canBeEvery ? everyName : undefined} colId={measure} columns={measures} pick={(to) => setMeasure(to ?? "")} />
            </ColumnPicks>
            <ColumnPicks label={t("groupX")}>
              <ColumnPick quiet label={t("facet")} none={t("noSeries")} colId={facet} columns={pool.filter((one) => one.colId !== x && one.colId !== by)} pick={(to) => setFacet(to ?? "")} />
              {kind === "scatter" ? <ColumnPick quiet label={t("measureX")} colId={measureX} columns={measures} pick={(to) => setMeasureX(to ?? "")} /> : <ColumnPick quiet label={t("axis")} colId={x} columns={pool} pick={(to) => setX(to ?? "")} />}
            </ColumnPicks>
          </div>
        ) : null}
        {undrawn ? (
          <p role="status" className="text-xs text-muted-foreground">
            {t("dotsMore", { n: undrawn })}
          </p>
        ) : null}
        <NotCounted cells={rowCount ? [] : numbers.flat()} />
        {unnamed.length ? (
          <p role="status" className="text-xs text-muted-foreground">
            {t("unnamed", { n: unnamed.length, cells: textsOf(unnamed) })}
          </p>
        ) : null}
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Before Grist sends the rows, nothing says the table has none. */}
          {!w.mappedRecords ? <WidgetSkeleton shape="chart" /> : data.length === 0 || series.length === 0 ? <WidgetNote>{found.filtering ? f("noMatch") : t("empty")}</WidgetNote> : drawing(tableId === null || isSummaryTable(tableId) ? undefined : { chosen: chosenLabel, choose })}
        </div>
        {/* A pie's legend is its slices: nothing else names its series. */}
        {kind === "pie" && (computed || rowCount) ? <p className="text-center text-xs">{of}</p> : null}
      </div>
    </WidgetShell>
  )
}
