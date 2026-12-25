/** A chart as it is drawn, for whoever has its data (series.ts): the picture, and its numbers in a table for a screen reader. */
import { useEffect, useState, type ComponentProps, type ReactNode } from "react"

import { useMessages } from "grist-widget-sdk"
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, LineChart, Pie, PieChart, PolarAngleAxis, PolarGrid, Radar, RadarChart, useOffset, XAxis, YAxis } from "recharts"

import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@shared/ui/chart"

import { kitMessages } from "./kit-messages"
import { chartColour, type ChartKind, type Datum } from "./series"

/** A series: its key in the data (`s0`, `s1`…), and its name. */
export type Series = { key: string; name: string }

/** `text` writes a number of the table; `values` those of the axis and the tooltip, when they have a format of their own. The chart's bottom corners are free, for a button. */
export function ChartView({ kind, data, series, text, values, className }: { kind: ChartKind; data: Datum[]; series: Series[]; text: (value: number) => string; values?: (value: number) => string; className?: string }) {
  const t = useMessages(kitMessages)
  const config: ChartConfig = Object.fromEntries(series.map((s, i) => [s.key, { label: s.name, color: chartColour(i) }]))
  return (
    <>
      <ChartContainer config={config} className={className} data-kind={kind}>
        {chart(kind, data, series, values)}
      </ChartContainer>
      {/* A table keeps its height whatever its class says: hidden by itself, it would make the page scroll. */}
      <div className="sr-only">
        <table>
          <caption>{t("chartData")}</caption>
          <thead>
            <tr>
              <th scope="col">{t("chartCategory")}</th>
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
                  <td key={s.key}>{d[s.key] === null ? "—" : text(Number(d[s.key]))}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

/** Room for the top label of the value axis: without it, Recharts leaves out the one below. */
const MARGIN = { top: 12 }

/** A series is drawn through a total it doesn't have (`connectNulls`): a number alone between two of those would not be seen. */
function chart(kind: ChartKind, data: Datum[], series: Series[], values?: (value: number) => string) {
  const tooltip = <ChartTooltip content={<ChartTooltipContent formatter={values && ((value, name, item) => <TooltipRow name={name} colour={item.payload?.fill ?? item.color} value={values(Number(value))} />)} />} />
  const legend = <ChartLegend content={<ChartLegendContent className="flex-wrap gap-y-1 px-8" />} />
  const axes = (
    <>
      <CartesianGrid vertical={false} />
      <XAxis dataKey="label" tickLine={false} axisLine={false} />
      <YAxis tickLine={false} axisLine={false} width="auto" tickFormatter={values} />
    </>
  )
  const fill = (s: Series) => `var(--color-${s.key})`
  switch (kind) {
    case "bar":
    case "stacked":
      return (
        <BarChart data={data} margin={MARGIN} accessibilityLayer>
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
        <LineChart data={data} margin={MARGIN} accessibilityLayer>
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
        <AreaChart data={data} margin={MARGIN} accessibilityLayer>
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
        <ComposedChart data={data} margin={MARGIN} accessibilityLayer>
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
              <Cell key={d.label} fill={chartColour(i)} />
            ))}
          </Pie>
        </PieChart>
      )
    case "radar":
      return (
        <CentredRadar data={data}>
          {tooltip}
          {legend}
          <PolarGrid />
          <PolarAngleAxis dataKey="label" />
          {series.map((s) => (
            <Radar connectNulls key={s.key} dataKey={s.key} name={s.name} stroke={fill(s)} fill={fill(s)} fillOpacity={0.25} />
          ))}
        </CentredRadar>
      )
  }
}

/** Recharts draws a radar around the middle of the chart, whatever its legend takes at the bottom: as much is left at the top, or a legend of several lines would cover it. */
function CentredRadar({ children, ...props }: ComponentProps<typeof RadarChart>) {
  const [top, setTop] = useState(0)
  return (
    <RadarChart {...props} margin={{ top }}>
      <TellLegend height={setTop} />
      {children}
    </RadarChart>
  )
}
function TellLegend({ height }: { height: (px: number) => void }) {
  const px = useOffset()?.bottom ?? 0
  useEffect(() => height(px), [height, px])
  return null
}

/** A line of the tooltip, as ChartTooltipContent draws one, its value in its column's format. */
function TooltipRow({ name, colour, value }: { name: ReactNode; colour?: string; value: string }) {
  return (
    <span className="flex w-full items-center gap-2">
      <span className="size-2.5 shrink-0 rounded-xs" style={{ background: colour }} />
      <span className="text-muted-foreground">{name}</span>
      <span className="ml-auto font-medium text-foreground tabular-nums">{value}</span>
    </span>
  )
}
