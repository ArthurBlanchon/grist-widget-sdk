import { Fragment, useMemo, useState } from "react"

import { defineGristWidget, gristCellText, useMessages, useWidgetLanguage, type GristCell, type GristTranslate } from "grist-widget-sdk"

import { cellLine, useCellLabels } from "@shared/grist/cell"
import { NotCounted } from "@shared/grist/not-counted"
import { LOCALES } from "@shared/i18n"
import { Badge } from "@shared/ui/badge"
import { Button } from "@shared/ui/button"
import { RowButton } from "@shared/ui/row-button"
import { reportUrl } from "@shared/report-url"
import { choice, defineSettings } from "@shared/grist/settings"
import { SettingsButton, settingsView } from "@shared/grist/settings-view"
import { WidgetNote, WidgetShell } from "@shared/grist/shell"
import { isSummaryTable } from "@shared/grist/summary-table"

import { AGGREGATES, BLANK, aggregate, groupItems, itemsOf, pivotItems, type Item, type Numbers } from "./group"
import { messages } from "./messages"

export const widget = defineGristWidget({
  title: "Grouped view",
  description: "Rows grouped by a column, with counts and totals; with a second column, a pivot table. Clicking a group filters the linked widgets.",
  reportUrl: reportUrl(),
  languages: LOCALES,
  requiredAccess: "read table",
  // Options carry their version (ADR 0017).
  optionsVersion: 1,
  allowSelectBy: true,
  columns: [
    { name: "Group", title: "Group by" },
    { name: "Label", optional: true, title: "Row label" },
    { name: "Across", optional: true, title: "Across (pivot table)" },
    { name: "Value", type: "Numeric,Int", optional: true, title: "Value to total" },
  ],
})

/** Groups (list or pivot rows), rows of an open group and pivot columns shown at a time, each with a button for the next. Totals count every row. */
const GROUPS_SHOWN = 50
const ITEMS_SHOWN = 10
const COLUMNS_SHOWN = 20

/** A date and time is grouped by its day, on its column's clock. */
const DAY = { widgetOptions: { timeFormat: "" } }

export const settings = defineSettings(messages, {
  aggregate: choice({ label: "total", hint: "totalHint", of: AGGREGATES, default: "sum" }),
})

export const Settings = settingsView(settings)

export default function App() {
  const w = widget.useGrist()
  const t = useMessages(messages)
  const locale = useWidgetLanguage()
  const { aggregate: fn } = settings.read(w.widgetOptions)
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set())
  const [listed, setListed] = useState(GROUPS_SHOWN)
  const [itemsListed, setItemsListed] = useState<Readonly<Record<string, number>>>({})
  const [filter, setFilter] = useState<string | null>(null)

  const hasValue = Boolean(w.mappings.Value)
  const pivot = Boolean(w.mappings.Across)
  const yesNo = useCellLabels()
  const [items, numbers] = useMemo(() => {
    const numbers = new Map<string, number>()
    const keys = (cell: GristCell | undefined) => {
      const keys = new Set<string>()
      for (const item of itemsOf(cell)) {
        const key = cellLine(item, DAY, yesNo).trim()
        if (item.kind === "number") numbers.set(key, item.value)
        if (key !== BLANK) keys.add(key)
      }
      return keys.size ? [...keys] : [BLANK]
    }
    const items = (w.mappedRecords ?? []).map<Item>(({ id, cells }) => ({
      id,
      groups: keys(cells.Group),
      across: keys(cells.Across),
      value: cells.Value,
      label: (cells.Label && cellLine(cells.Label, undefined, yesNo).trim()) || `#${id}`,
    }))
    return [items, numbers] as const
  }, [w.mappedRecords, yesNo])

  const number = useMemo(() => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }), [locale])
  const name = (key: string) => (key === BLANK ? t("blank") : key)
  /** What a set of rows adds up to: the chosen total of their values, or their count. */
  const total = (rows: Item[]) => {
    if (!hasValue) return number.format(rows.length)
    const v = aggregate(
      rows.map((r) => r.value),
      fn,
    )
    return v === null ? "—" : number.format(v)
  }

  /** Filter the linked widgets to these rows, or show them all again when `key` is the active filter. */
  const filterTo =
    w.currentTableId === null || isSummaryTable(w.currentTableId)
      ? null
      : (key: string, rows: Item[]) => {
          const off = filter === key
          setFilter(off ? null : key)
          void w.setLinkedRowSelection(off ? null : rows.map((r) => r.id))
        }

  const groups = useMemo(() => (pivot ? [] : groupItems(items, numbers)), [items, numbers, pivot])

  if (items.length === 0) {
    return <WidgetShell><WidgetNote>{t("empty")}</WidgetNote></WidgetShell>
  }

  return (
    <WidgetShell>
      <header className="flex flex-wrap items-center gap-2">
        <p className="flex-1 text-xs text-muted-foreground">
          {t("count", { n: items.length })}
          {/* Nobody should read an average as a total. */}
          {hasValue && fn !== "sum" ? ` · ${t(fn)}` : null}
        </p>
        <SettingsButton />
      </header>
      <NotCounted cells={items.flatMap((item) => item.value ?? [])} />

      {pivot ? <PivotTable items={items} numbers={numbers} name={name} total={total} filter={filter} filterTo={filterTo} format={number.format} t={t} /> : null}

      {!pivot ? (
        <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
          {groups.slice(0, listed).map((g) => {
            const open = !collapsed.has(g.key)
            const shown = itemsListed[g.key] ?? ITEMS_SHOWN
            const label = name(g.key)
            return (
              <li key={g.key} className="rounded-lg border">
                <div className="flex items-center gap-2 px-2 py-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="min-w-0 flex-1 justify-start"
                    aria-expanded={open}
                    onClick={() =>
                      setCollapsed((c) => {
                        const next = new Set(c)
                        if (open) next.add(g.key)
                        else next.delete(g.key)
                        return next
                      })
                    }
                  >
                    <span aria-hidden>{open ? "▾" : "▸"}</span>
                    <span className="truncate font-medium">{label}</span>
                  </Button>
                  <Badge variant="secondary">{t("rows", { n: g.items.length })}</Badge>
                  {filterTo ? (
                    <Button
                      variant={filter === g.key ? "default" : "outline"}
                      size="sm"
                      aria-pressed={filter === g.key}
                      aria-label={t("filterGroup", { name: label, total: total(g.items) })}
                      onClick={() => filterTo(g.key, g.items)}
                    >
                      {total(g.items)}
                    </Button>
                  ) : (
                    <span className="px-2 text-sm font-medium tabular-nums">{total(g.items)}</span>
                  )}
                </div>
                {open ? (
                  <ul className="flex flex-col border-t py-1">
                    {g.items.slice(0, shown).map((item) => (
                      <li key={item.id}>
                        <RowButton
                          aria-current={w.record?.id === item.id ? "true" : undefined}
                          onClick={() => void w.setCursorPosition({ rowId: item.id })}
                          className="items-center gap-2 px-4 py-1 text-sm aria-current:font-semibold"
                        >
                          <span className="min-w-0 flex-1 truncate">{item.label}</span>
                          {item.value ? <span className="tabular-nums">{gristCellText(item.value)}</span> : null}
                        </RowButton>
                      </li>
                    ))}
                    {g.items.length > shown ? (
                      <li className="px-2 pt-1">
                        <More
                          label={t("moreItems", { n: Math.min(ITEMS_SHOWN * 5, g.items.length - shown), left: number.format(g.items.length - shown) })}
                          onClick={() => setItemsListed((m) => ({ ...m, [g.key]: shown + ITEMS_SHOWN * 5 }))}
                        />
                      </li>
                    ) : null}
                  </ul>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : null}
      {groups.length > listed ? (
        <More
          label={t("moreGroups", { n: Math.min(GROUPS_SHOWN, groups.length - listed), left: number.format(groups.length - listed) })}
          onClick={() => setListed((n) => n + GROUPS_SHOWN)}
        />
      ) : null}
    </WidgetShell>
  )
}

function PivotTable({
  items,
  numbers,
  name,
  total,
  filter,
  filterTo,
  format,
  t,
}: {
  items: Item[]
  numbers: Numbers
  name: (key: string) => string
  total: (rows: Item[]) => string
  filter: string | null
  filterTo: ((key: string, rows: Item[]) => void) | null
  format: (n: number) => string
  t: GristTranslate<keyof (typeof messages)["en"]>
}) {
  const p = useMemo(() => pivotItems(items, numbers), [items, numbers])
  const [rowsListed, setRowsListed] = useState(GROUPS_SHOWN)
  const [columnsListed, setColumnsListed] = useState(COLUMNS_SHOWN)
  const columns = p.columns.slice(0, columnsListed)
  const cell = (key: string, rows: Item[], label: string) =>
    rows.length === 0 ? (
      <td className="px-2 py-1 text-right text-muted-foreground">·</td>
    ) : !filterTo ? (
      <td className="px-2 py-1 text-right tabular-nums">{total(rows)}</td>
    ) : (
      <td className="p-0 text-right">
        <RowButton
          aria-pressed={filter === key}
          aria-label={label}
          onClick={() => filterTo(key, rows)}
          className="justify-end px-2 py-1 tabular-nums aria-pressed:bg-primary aria-pressed:text-primary-foreground"
        >
          {total(rows)}
        </RowButton>
      </td>
    )
  return (
    <div className="min-h-0 flex-1 overflow-auto rounded-lg border">
      <table className="w-full border-collapse text-sm">
        <thead className="sticky top-0 bg-muted">
          <tr>
            <th scope="col" className="px-2 py-1 text-left font-medium">
              <span className="sr-only">{t("groups")}</span>
            </th>
            {columns.map((c) => (
              <th key={c} scope="col" className="px-2 py-1 text-right font-medium">
                {name(c)}
              </th>
            ))}
            <th scope="col" className="px-2 py-1 text-right font-semibold">
              {t("all")}
            </th>
          </tr>
        </thead>
        <tbody>
          {p.rows.slice(0, rowsListed).map((r) => (
            <tr key={r} className="border-t">
              <th scope="row" className="px-2 py-1 text-left font-medium">
                {name(r)}
              </th>
              {columns.map((c) => (
                <Fragment key={c}>{cell(`${r}\u0000${c}`, p.cell(r, c), t("filterCell", { row: name(r), column: name(c), total: total(p.cell(r, c)) }))}</Fragment>
              ))}
              {cell(`${r}\u0000*`, p.rowItems(r), t("filterGroup", { name: name(r), total: total(p.rowItems(r)) }))}
            </tr>
          ))}
          <tr className="border-t font-semibold">
            <th scope="row" className="px-2 py-1 text-left">
              {t("all")}
            </th>
            {columns.map((c) => (
              <Fragment key={c}>{cell(`*\u0000${c}`, p.columnItems(c), t("filterGroup", { name: name(c), total: total(p.columnItems(c)) }))}</Fragment>
            ))}
            {cell("*", p.all, t("filterAll", { total: total(p.all) }))}
          </tr>
        </tbody>
      </table>
      <div className="flex flex-wrap gap-2 p-2 empty:hidden">
        {p.rows.length > rowsListed ? (
          <More
            label={t("moreGroups", { n: Math.min(GROUPS_SHOWN, p.rows.length - rowsListed), left: format(p.rows.length - rowsListed) })}
            onClick={() => setRowsListed((n) => n + GROUPS_SHOWN)}
          />
        ) : null}
        {p.columns.length > columnsListed ? (
          <More
            label={t("moreColumns", { n: Math.min(COLUMNS_SHOWN, p.columns.length - columnsListed), left: format(p.columns.length - columnsListed) })}
            onClick={() => setColumnsListed((n) => n + COLUMNS_SHOWN)}
          />
        ) : null}
      </div>
    </div>
  )
}

/** The button that shows the next groups, rows or columns. */
function More({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button size="sm" variant="outline" className="h-auto self-start whitespace-normal" onClick={onClick}>
      {label}
    </Button>
  )
}
