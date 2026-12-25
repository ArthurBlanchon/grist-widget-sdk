import { useEffect, useMemo, useState } from "react"
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ComposedChart, Line, LineChart, Pie, PieChart, PolarAngleAxis, PolarGrid, Radar, RadarChart, XAxis, YAxis, Cell } from "recharts"

import { defineGristWidget, gristCellText, useMessages, useWidgetLanguage } from "grist-widget-sdk"

import { LOCALES } from "@shared/i18n"
import { Button } from "@shared/ui/button"
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@shared/ui/chart"
import { reportUrl } from "@shared/report-url"
import { WidgetNote, WidgetShell } from "@shared/grist/shell"

import { messages } from "./messages"
import { AGGREGATES, KINDS, ORDERED_KINDS, buildData, readSettings, type ChartKind } from "./series"

export const widget = defineGristWidget({
  title: "Chart builder",
  description: "Bar, line, area, pie, radar or combined charts of a table, grouped by a column, in the theme's colours.",
  reportUrl: reportUrl(),
  languages: LOCALES,
  requiredAccess: "read table",
  cells: true,
  // Reading the columns' labels is refused below full access, as expected: nothing to tell the person.
  suppressAlerts: ["access-insufficient"],
  // Options carry their version (ADR 0017): version 1, read as before.
  optionsVersion: 1,
  columns: [
    { name: "Label", title: "Group by (the chart's categories)" },
    { name: "Values", type: "Numeric,Int", allowMultiple: true, title: "Numbers to chart (a series each)" },
  ],
})

/** The cells without a number that the widget names at most. */
const LEFT_SHOWN = 3

const colour = (i: number) => `var(--chart-${(i % 5) + 1})`

export default function App() {
  const w = widget.useGrist()
  const t = useMessages(messages)
  const locale = useWidgetLanguage()
  const { kind, fn } = readSettings(w.widgetOptions)

  // Series names: the mapped columns' labels in Grist where someone gave the widget
  // full access (it used to ask for it), else their ids, which Grist makes from the labels.
  const mappedValues = w.mappings.Values
  const valueCols = Array.isArray(mappedValues) ? mappedValues : mappedValues ? [mappedValues] : []
  const seriesCount = valueCols.length
  const [labels, setLabels] = useState<ReadonlyMap<string, string>>(new Map())
  const { listColumns } = w
  const tableId = w.currentTableId
  useEffect(() => {
    if (!tableId) return
    let live = true
    listColumns(tableId).then(
      (cols) => live && setLabels(new Map(cols.map((c) => [c.colId, c.label?.trim() || c.colId]))),
      () => undefined,
    )
    return () => {
      live = false
    }
  }, [listColumns, tableId])

  const series = valueCols.map((col, i) => ({ key: `s${i}`, name: labels.get(col) ?? col.replaceAll("_", " ") }))
  // The React compiler memoizes this; the rows are a section's, so it stays light.
  const rows = (w.mappedRecords ?? []).map((r) => ({ label: r.cells.Label, values: r.cells.Values }))
  const data = buildData(rows, seriesCount, fn, t("blank"), t("other"), ORDERED_KINDS.includes(kind))
  const left = rows.flatMap((r) => r.values).filter((cell) => cell.kind !== "number" && cell.kind !== "empty")
  const leftTexts = [...new Set(left.map((cell) => gristCellText(cell)))]
  const config: ChartConfig = Object.fromEntries(series.map((s, i) => [s.key, { label: s.name, color: colour(i) }]))
  const number = useMemo(() => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }), [locale])

  const save = (patch: Record<string, unknown>) => void w.patchWidgetOptions(patch)

  return (
    <WidgetShell>
      <header className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label={t("kind")} className="flex flex-wrap gap-1">
          {KINDS.map((k) => (
            <Button key={k} size="sm" variant={kind === k ? "secondary" : "ghost"} aria-pressed={kind === k} onClick={() => save({ chart: k })}>
              {t(k)}
            </Button>
          ))}
        </div>
        <div role="group" aria-label={t("aggregate")} className="ml-auto flex gap-1">
          {AGGREGATES.map((a) => (
            <Button key={a} size="sm" variant={fn === a ? "secondary" : "ghost"} aria-pressed={fn === a} onClick={() => save({ aggregate: a })}>
              {t(a)}
            </Button>
          ))}
        </div>
      </header>

      {data.length === 0 || series.length === 0 ? (
        <WidgetNote>{t("empty")}</WidgetNote>
      ) : (
        <>
          {left.length ? (
            <p role="status" className="text-xs text-muted-foreground">
              {t("left", { n: left.length, cells: leftTexts.slice(0, LEFT_SHOWN).join(", ") + (leftTexts.length > LEFT_SHOWN ? "…" : "") })}
            </p>
          ) : null}
          <ChartContainer config={config} className="min-h-0 w-full flex-1" data-kind={kind}>
            {chart(kind, data, series, kind === "pie" ? data.map((_, i) => colour(i)) : [])}
          </ChartContainer>
          <table className="sr-only">
            <caption>{t("tableCaption")}</caption>
            <thead>
              <tr>
                <th scope="col">{t("label")}</th>
                {series.map((s) => (
                  <th key={s.key} scope="col">
                    {s.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.label}>
                  <th scope="row">{d.label}</th>
                  {series.map((s) => (
                    <td key={s.key}>{d[s.key] === null ? "—" : number.format(Number(d[s.key]))}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </WidgetShell>
  )
}

type Series = { key: string; name: string }

/** A series is drawn through a total it doesn't have (`connectNulls`): a number alone between two of those would not be seen. */
function chart(kind: ChartKind, data: Record<string, unknown>[], series: Series[], sliceColours: string[]) {
  const tooltip = <ChartTooltip content={<ChartTooltipContent />} />
  const legend = <ChartLegend content={<ChartLegendContent />} />
  const axes = (
    <>
      <CartesianGrid vertical={false} />
      <XAxis dataKey="label" tickLine={false} axisLine={false} />
      <YAxis tickLine={false} axisLine={false} width="auto" />
    </>
  )
  const fill = (s: Series) => `var(--color-${s.key})`
  switch (kind) {
    case "bar":
    case "stacked":
      return (
        <BarChart data={data} accessibilityLayer>
          {axes}
          {tooltip}
          {legend}
          {series.map((s) => (
            <Bar key={s.key} dataKey={s.key} name={s.name} fill={fill(s)} radius={4} stackId={kind === "stacked" ? "all" : undefined} />
          ))}
        </BarChart>
      )
    case "line":
      return (
        <LineChart data={data} accessibilityLayer>
          {axes}
          {tooltip}
          {legend}
          {series.map((s) => (
            <Line connectNulls key={s.key} dataKey={s.key} name={s.name} stroke={fill(s)} strokeWidth={2} dot={false} type="monotone" />
          ))}
        </LineChart>
      )
    case "area":
      return (
        <AreaChart data={data} accessibilityLayer>
          {axes}
          {tooltip}
          {legend}
          {series.map((s) => (
            <Area connectNulls key={s.key} dataKey={s.key} name={s.name} stroke={fill(s)} fill={fill(s)} fillOpacity={0.3} type="monotone" />
          ))}
        </AreaChart>
      )
    case "combined":
      // The first series as bars, the others as lines over them.
      return (
        <ComposedChart data={data} accessibilityLayer>
          {axes}
          {tooltip}
          {legend}
          {series.map((s, i) =>
            i === 0 ? <Bar key={s.key} dataKey={s.key} name={s.name} fill={fill(s)} radius={4} /> : <Line connectNulls key={s.key} dataKey={s.key} name={s.name} stroke={fill(s)} strokeWidth={2} type="monotone" />,
          )}
        </ComposedChart>
      )
    case "pie":
      // The first series, a slice per label.
      return (
        <PieChart>
          {tooltip}
          <Pie data={data} dataKey={series[0]!.key} nameKey="label" innerRadius="40%">
            {data.map((d, i) => (
              <Cell key={String(d.label)} fill={sliceColours[i]} />
            ))}
          </Pie>
        </PieChart>
      )
    case "radar":
      return (
        <RadarChart data={data}>
          {tooltip}
          {legend}
          <PolarGrid />
          <PolarAngleAxis dataKey="label" />
          {series.map((s) => (
            <Radar connectNulls key={s.key} dataKey={s.key} name={s.name} stroke={fill(s)} fill={fill(s)} fillOpacity={0.25} />
          ))}
        </RadarChart>
      )
  }
}
