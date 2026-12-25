import { Fragment, useMemo, useState } from "react"

import { defineGristWidget, useMessages, useWidgetLanguage, type GristTranslate } from "grist-widget-sdk"

import { dateText, useCellLabels, valueShown } from "@shared/grist/cell"
import { LOCALES } from "@shared/i18n"
import { Badge } from "@shared/ui/badge"
import { Button } from "@shared/ui/button"
import { RowButton } from "@shared/ui/row-button"
import { reportUrl } from "@shared/report-url"
import { WidgetNote, WidgetShell } from "@shared/grist/shell"

import { AGGREGATES, BLANK, aggregate, groupItems, keyOf, keysOf, numberOf, pivotItems, readAggregate, type Item } from "./group"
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

/** A date's day as the language writes it: a date and time's on its column's time zone, the day it is grouped by (`keyOf`). */
function dayText(date: Date & { timezone?: string }, locale: string): string {
  if (date.timezone) {
    try {
      return new Intl.DateTimeFormat(locale, { timeZone: date.timezone, dateStyle: "medium" }).format(date)
    } catch {
      // A zone the browser doesn't know: UTC's day, as it is grouped by.
    }
  }
  return dateText(date, "Date", locale)
}

export default function App() {
  const w = widget.useGrist()
  const t = useMessages(messages)
  const locale = useWidgetLanguage()
  const fn = readAggregate(w.widgetOptions)
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set())
  const [listed, setListed] = useState(GROUPS_SHOWN)
  const [itemsListed, setItemsListed] = useState<Readonly<Record<string, number>>>({})
  const [filter, setFilter] = useState<string | null>(null)

  const hasValue = Boolean(w.mappings.Value)
  const pivot = Boolean(w.mappings.Across)
  const yesNo = useCellLabels()
  // A value is grouped and ordered by its key, and named as the person reads it.
  const [items, names] = useMemo(() => {
    const names = new Map<string, string>()
    const keys = (cell: unknown) => {
      for (const value of Array.isArray(cell) ? cell : [cell]) {
        const key = keyOf(value)
        // A date groups by its day, so it is named by its day, a time aside.
        if (key !== BLANK && !names.has(key)) names.set(key, (value instanceof Date ? dayText(value, locale) : valueShown(value, locale, yesNo).trim()) || key)
      }
      return keysOf(cell)
    }
    const items = (w.mappedRecords ?? []).map<Item>((row) => ({
      id: row.id,
      groups: keys(row.Group),
      across: keys(row.Across),
      value: numberOf(row.Value),
      label: valueShown(row.Label, locale, yesNo).trim() || `#${row.id}`,
    }))
    return [items, names] as const
  }, [w.mappedRecords, locale, yesNo])

  const number = useMemo(() => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }), [locale])
  const name = (key: string) => (key === BLANK ? t("blank") : (names.get(key) ?? key))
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
  function filterTo(key: string, rows: Item[]) {
    const off = filter === key
    setFilter(off ? null : key)
    void w.setLinkedRowSelection(off ? null : rows.map((r) => r.id))
  }

  const groups = useMemo(() => (pivot ? [] : groupItems(items)), [items, pivot])

  if (items.length === 0) {
    return <WidgetShell><WidgetNote>{t("empty")}</WidgetNote></WidgetShell>
  }

  return (
    <WidgetShell>
      <header className="flex flex-wrap items-center gap-2">
        <p className="flex-1 text-xs text-muted-foreground">{t("count", { n: items.length })}</p>
        {hasValue ? (
          <div role="group" aria-label={t("total")} className="flex gap-1">
            {AGGREGATES.map((a) => (
              <Button key={a} size="sm" variant={fn === a ? "secondary" : "ghost"} aria-pressed={fn === a} onClick={() => void w.patchWidgetOptions({ aggregate: a })}>
                {t(a)}
              </Button>
            ))}
          </div>
        ) : null}
      </header>

      {pivot ? <PivotTable items={items} name={name} total={total} filter={filter} filterTo={filterTo} format={number.format} t={t} /> : null}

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
                  <Button
                    variant={filter === g.key ? "default" : "outline"}
                    size="sm"
                    aria-pressed={filter === g.key}
                    aria-label={t("filterGroup", { name: label, total: total(g.items) })}
                    onClick={() => filterTo(g.key, g.items)}
                  >
                    {total(g.items)}
                  </Button>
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
                          {hasValue && item.value !== null ? <span className="tabular-nums">{number.format(item.value)}</span> : null}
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
  name,
  total,
  filter,
  filterTo,
  format,
  t,
}: {
  items: Item[]
  name: (key: string) => string
  total: (rows: Item[]) => string
  filter: string | null
  filterTo: (key: string, rows: Item[]) => void
  format: (n: number) => string
  t: GristTranslate<keyof (typeof messages)["en"]>
}) {
  const p = useMemo(() => pivotItems(items), [items])
  const [rowsListed, setRowsListed] = useState(GROUPS_SHOWN)
  const [columnsListed, setColumnsListed] = useState(COLUMNS_SHOWN)
  const columns = p.columns.slice(0, columnsListed)
  const cell = (key: string, rows: Item[], label: string) =>
    rows.length === 0 ? (
      <td className="px-2 py-1 text-right text-muted-foreground">·</td>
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
