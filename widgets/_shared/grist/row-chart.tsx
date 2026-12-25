/** A chart of rows, for a widget that reads its table with `useTable()`. */
import { lazy, Suspense } from "react"

import { gristCellText, useMessages, type GristCell } from "grist-widget-sdk"

import { cn } from "@shared/lib/utils"

import { kitMessages } from "./kit-messages"
import { NotCounted } from "./not-counted"
import { NoRows } from "./page"
import { buildData, chartColour, KINDS, ORDERED_KINDS, type ChartKind } from "./series"
import { cellOf, columnOf, labelOf, type GristTableRow } from "./table"

// Recharts is most of a small widget's weight: a page without a chart doesn't load it.
const View = /* @__PURE__ */ lazy(async () => ({ default: (await import("./chart-view")).ChartView }))

/** A pie's slices: the theme's five colours, each once. */
const SLICES = 5

/** What orders two groups: their days, numbers or texts, those without one last. */
const { compare: compareTexts } = new Intl.Collator(undefined, { numeric: true })
function compare(a: unknown, b: unknown): number {
  if (a === b) return 0
  if (a === null || b === null) return a === null ? 1 : -1
  return typeof a === "string" ? compareTexts(a, String(b)) : Number(a) - Number(b)
}

/**
 * The rows grouped `by` a column, or by what a function gives for each
 * (`(r) => r.Due?.slice(0, 7)`, the month), and for each group the `sum` of a
 * column of numbers, of several, or its number of rows. Days, numbers and
 * what a function gives are put in order; the others come as the rows do.
 */
export function GristChart({
  rows,
  type = "bar",
  by,
  sum,
  className,
}: {
  rows: readonly GristTableRow[]
  type?: ChartKind
  by: string | ((row: GristTableRow) => string | number | null | undefined)
  sum?: string | readonly string[]
  /** Its height, as `h-80`. */
  className?: string
}) {
  const t = useMessages(kitMessages)
  if (!KINDS.includes(type)) throw new Error(`GristChart draws ${KINDS.join(", ")}: "${String(type)}" isn't one.`)
  const model = rows[0]
  if (!model) return <NoRows />

  const sums = sum === undefined ? [] : [sum].flat()
  if (type === "pie" && sums.length > 1) throw new Error("GristChart draws one column as a pie: give `sum` one, or draw bars.")
  for (const column of sums) {
    cellOf(model, column)
    if (!/^(Numeric|Int|Any)$/.test(columnOf(model, column).type ?? "Any")) throw new Error(`GristChart sums numbers, and "${column}" isn't a column of numbers. Without \`sum\`, it counts the rows.`)
  }

  const ordered = typeof by === "function" || /^(Date|DateTime|Numeric|Int)\b/.test(columnOf(model, by).type ?? "")
  const groups = rows.map((row) => {
    const value: unknown = typeof by === "function" ? (by(row) ?? null) : row[by]
    return { row, value: value === "" ? null : value, name: typeof by === "function" ? String(value ?? "") : nameOf(row, by, t) }
  })
  if (ordered) groups.sort((a, b) => compare(a.value, b.value))

  const cells = groups.map(({ row, name }) => ({ label: textCell(name), values: sums.length ? sums.map((column) => cellOf(row, column)) : [ONE] }))
  const data = buildData(cells, sums.length || 1, "sum", t("blank"), t("other"), type !== "pie" && (ordered || ORDERED_KINDS.includes(type)), type === "pie" ? SLICES : undefined)
  const series = sums.length ? sums.map((column, i) => ({ key: `s${i}`, name: labelOf(model, column) })) : [{ key: "s0", name: t("chartCount") }]
  // One axis for all: it is written as the first column is.
  const text = (value: number) => gristCellText({ kind: "number", value }, sums[0] ? columnOf(model, sums[0]) : undefined)
  const size = cn("aspect-auto h-60 w-full shrink-0", className)
  return (
    <div className="relative flex shrink-0 flex-col gap-2">
      {sums.length ? <NotCounted cells={cells.flatMap(({ values }) => values)} /> : null}
      <Suspense fallback={<div className={size} />}>
        <View kind={type} data={data} series={series} text={text} values={text} className={size} />
      </Suspense>
      {type === "pie" ? (
        <ul aria-hidden className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs">
          {data.map((slice, i) => (
            <li key={slice.label} className="flex items-center gap-1.5">
              <span className="size-2 shrink-0 rounded-xs" style={{ background: chartColour(i) }} />
              <span className="wrap-anywhere">{slice.label}</span>
              <span className="whitespace-nowrap text-muted-foreground tabular-nums">{slice.s0 === null ? "—" : text(Number(slice.s0))}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

const ONE: GristCell = { kind: "number", value: 1 }
const textCell = (value: string): GristCell => ({ kind: "text", value })

/** A cell as the group it names, as its column writes it; a date and time is its day. */
function nameOf(row: GristTableRow, column: string, t: (key: "yes" | "no") => string): string {
  const [cell, info] = [cellOf(row, column), columnOf(row, column)]
  if (cell.kind === "bool") return t(cell.value ? "yes" : "no")
  return gristCellText(cell, { ...info, widgetOptions: { ...info.widgetOptions, timeFormat: "" } }).trim()
}
