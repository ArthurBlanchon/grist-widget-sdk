/** A chart as it is drawn, for whoever has its data (series.ts): the picture, what its colours say, and its numbers in a table for a screen reader. */
import { useCallback } from "react"

import { useMessages } from "grist-widget-sdk"
import { Area, Bar, BarChart, CartesianGrid, ComposedChart, Line, Pie, PieChart, PolarAngleAxis, PolarGrid, Radar, RadarChart, Text, Tooltip, useChartWidth, usePlotArea, XAxis, YAxis, type TooltipContentProps } from "recharts"

import { cn } from "@shared/lib/utils"
import { ChartContainer, type ChartConfig } from "@shared/ui/chart"

import { kitMessages } from "./kit-messages"
import { chartColour, MAX_CATEGORIES, sliceColour, type ChartKind, type Datum } from "./series"

/** A series: its key in the data (`s0`, `s1`…), and its name. */
export type Series = { key: string; name: string }

/** `text` writes a number. The legend leaves the chart's bottom corners free, for a button. */
export function ChartView({ kind, data, series, text, className }: { kind: ChartKind; data: Datum[]; series: Series[]; text: (value: number) => string; className?: string }) {
  const t = useMessages(kitMessages)
  const config: ChartConfig = Object.fromEntries(series.map((s, i) => [s.key, { label: s.name, color: chartColour(i) }]))
  const valueOf = (d: Datum, s: Series) => (d[s.key] === null ? "—" : text(Number(d[s.key])))
  const legend =
    kind === "pie"
      ? slicesOf(data).map((d) => ({ name: d.label, value: valueOf(d, series[0]!), colour: d.fill }))
      : series.map((s, i) => ({ name: s.name, value: undefined, colour: chartColour(i) }))
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <ChartContainer config={config} className="aspect-auto min-h-0 w-full flex-1" data-kind={kind}>
        {chart(kind, data, series, text)}
      </ChartContainer>
      {/* The table below says it to a screen reader. */}
      <ul aria-hidden className="flex flex-wrap justify-center gap-x-4 gap-y-1 px-8 text-xs">
        {legend.map(({ name, value, colour }) => (
          <li key={name} className="flex min-w-0 items-center gap-1.5">
            <span className="size-2 shrink-0 rounded-xs" style={{ background: colour }} />
            <span className="truncate">{name}</span>
            <span className="whitespace-nowrap text-muted-foreground tabular-nums empty:hidden">{value}</span>
          </li>
        ))}
      </ul>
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
                  <td key={s.key}>{valueOf(d, s)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/** Room for the top label of the value axis: without it, Recharts leaves out the one below. */
const MARGIN = { top: 12 }

/** A pie's slices: a total over zero is drawn, in the next colour; another has neither. */
function slicesOf(data: Datum[]) {
  let drawn = 0
  return data.map((d) => ({ ...d, fill: Number(d.s0) > 0 ? sliceColour(drawn++) : "none" }))
}

function chart(kind: ChartKind, data: Datum[], series: Series[], text: (value: number) => string) {
  const tooltip = <Tooltip content={(at) => <Pointed {...at} text={text} />} />
  const colour = (s: Series) => `var(--color-${s.key})`
  if (kind === "pie") {
    // The first series, a slice per label, from the top, clockwise: in the legend's order.
    return (
      <PieChart>
        {tooltip}
        <Pie data={slicesOf(data).filter((d) => d.fill !== "none")} dataKey="s0" nameKey="label" startAngle={90} endAngle={-270} innerRadius="50%" outerRadius="95%" stroke="var(--background)" strokeWidth={2} />
      </PieChart>
    )
  }
  if (kind === "radar") {
    const names = data.some((d) => d.label.length * LETTER > AROUND.left) ? 8 : 12
    return (
      <RadarChart data={data} margin={AROUND} outerRadius="100%">
        {tooltip}
        <PolarGrid />
        <PolarAngleAxis dataKey="label" tick={(at) => <NameAround {...at} count={data.length} every={Math.ceil(data.length / names)} />} />
        {series.map((s) => (
          <Radar connectNulls key={s.key} dataKey={s.key} name={s.name} stroke={colour(s)} fill={colour(s)} fillOpacity={0.15} />
        ))}
      </RadarChart>
    )
  }
  const bars = kind === "bar" || kind === "stacked"
  const lying = bars && data.some((d) => d.label.length > NAME)
  const numbers = { type: "number", tickLine: false, axisLine: false, tickFormatter: text } as const
  // A bar chart draws lines too, each category in a band of its own; Recharts keeps areas out of it.
  const Chart = kind === "area" ? ComposedChart : BarChart
  return (
    <Chart data={data} margin={MARGIN} layout={lying ? "vertical" : "horizontal"} stackOffset="sign" accessibilityLayer>
      <CartesianGrid vertical={lying} horizontal={!lying} />
      {lying ? <XAxis {...numbers} /> : <YAxis {...numbers} width="auto" />}
      {lying ? <NamesBeside count={data.length} /> : <NamesBelow data={data} />}
      {tooltip}
      {series.map((s, i) => {
        const named = { dataKey: s.key, name: s.name, fill: colour(s) }
        // Combined: the first series as bars, the others as lines over them.
        if (bars || (kind === "combined" && i === 0)) {
          const shape = kind === "stacked" ? { stackId: "all", stroke: data.length > MAX_CATEGORIES ? undefined : "var(--background)" } : { radius: lying ? END.right : END.top }
          return <Bar key={s.key} {...named} {...shape} maxBarSize={kind === "bar" && series.length > 1 ? undefined : 40} />
        }
        // Drawn through a total it doesn't have (`connectNulls`): a number alone between two of those would not be seen.
        const line = { ...named, connectNulls: true, type: "monotone", stroke: colour(s), strokeWidth: 2, dot: data.length <= MAX_CATEGORIES && { r: 3, fill: colour(s), fillOpacity: 1 } } as const
        return kind === "area" ? <Area key={s.key} {...line} fillOpacity={0.15} /> : <Line key={s.key} {...line} />
      })}
    </Chart>
  )
}

/** The rounded end of a bar that stands, or lies: its number's, never the axis's. */
const END: Record<"top" | "right", [number, number, number, number]> = { top: [4, 4, 0, 0], right: [0, 4, 4, 0] }
/** A name's longest, in letters, under a chart or around it; past it, bars lie down, their names beside them. */
const NAME = 24
/** A letter's width, and what a slanted name takes of the axis. */
const LETTER = 6.5
const SLANTED = 17
/** The room of the names around a radar: 12 at most, 8 when one takes two lines. */
const AROUND = { top: 32, right: 80, bottom: 32, left: 80 }

const cut = (name: string, letters: number) => (name.length > letters ? `${name.slice(0, Math.max(1, letters - 1)).trimEnd()}…` : name)

/**
 * The categories under the chart: side by side where all fit, else slanted, else one in so many. The tooltip has each name whole.
 * `useCallback`: Recharts lays the chart out again for a new function, which gives the axis its place, and the function again.
 */
function NamesBelow({ data }: { data: Datum[] }) {
  const { x, width } = usePlotArea() ?? { x: 0, width: 0 }
  const room = width / data.length
  const beside = Math.min(NAME, Math.max(...data.map((d) => d.label.length))) * LETTER < room
  const slanted = !beside && room > SLANTED
  // A slanted name goes back to the left: the first ones have less room.
  const short = useCallback((name: string, i: number) => cut(name, slanted ? Math.min(NAME, Math.floor((x + room * (i + 0.5)) / LETTER / Math.SQRT1_2)) : NAME), [slanted, x, room])
  return (
    <XAxis
      dataKey="label"
      scale="band"
      tickLine={false}
      axisLine={false}
      height="auto"
      interval={beside || slanted ? 0 : "equidistantPreserveStart"}
      {...(slanted ? { angle: -45, textAnchor: "end" } : {})}
      tickFormatter={short}
    />
  )
}

/** The categories beside bars that lie: on up to half of the chart, all of them unless they would touch. */
function NamesBeside({ count }: { count: number }) {
  const { height } = usePlotArea() ?? { height: 0 }
  const letters = Math.floor((useChartWidth() ?? 0) / 2 / LETTER)
  const short = useCallback((name: string) => cut(name, letters), [letters])
  return <YAxis type="category" dataKey="label" tickLine={false} axisLine={false} width="auto" interval={height / count > 12 ? 0 : "equidistantPreserveStart"} minTickGap={0} tickFormatter={short} />
}

/** A category around a radar, on two lines at most: one in `every`, the last not beside the first. Recharts measures it in its `style` only. */
function NameAround({ x, y, index, payload, textAnchor, count, every }: { x: number | string; y: number | string; index: number; payload: { value: string }; textAnchor?: string; count: number; every: number }) {
  const width = useChartWidth() ?? 0
  if (index % every || index + every > count) return null
  const at = Number(x)
  return (
    <Text x={at} y={y} textAnchor={textAnchor as "start"} verticalAnchor={textAnchor !== "middle" ? "middle" : index ? "start" : "end"} width={textAnchor === "start" ? width - at : textAnchor === "end" ? at : width / 3} maxLines={2} style={{ fontSize: "var(--text-xs)" }} className="recharts-polar-angle-axis-tick-value">
      {payload.value}
    </Text>
  )
}

/** What the pointer is on: a category, and each series' number there. */
function Pointed({ active, label, payload, text }: TooltipContentProps & { text: (value: number) => string }) {
  if (!active || !payload.length) return null
  return (
    <div className="flex max-w-xs min-w-32 flex-col gap-1.5 rounded-lg border bg-background px-2.5 py-1.5 text-xs shadow-xl">
      {label === undefined ? null : <p className="font-medium wrap-anywhere">{label}</p>}
      {payload.map(({ dataKey, name, value, color, payload: datum }) => (
        <p key={String(dataKey)} className="flex items-center gap-2">
          <span className="size-2.5 shrink-0 rounded-xs" style={{ background: datum?.fill ?? color }} />
          <span className="text-muted-foreground wrap-anywhere">{name}</span>
          <span className="ml-auto font-medium text-foreground tabular-nums">{text(Number(value))}</span>
        </p>
      ))}
    </div>
  )
}
