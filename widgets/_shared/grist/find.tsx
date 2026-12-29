/**
 * A person's search and filter over what a widget shows: the state, what it
 * lets through, and its two controls. Theirs alone: kept in their browser,
 * never in the widget's options, so no one else's view changes.
 *
 * In a frame's heart:
 *
 *   const found = useRowFind({ rows, columns, text })
 *   <Tools><SearchAndFilter {...found} /></Tools>
 *   <FilterBar {...found} />
 *   {found.rows.map(…)}
 *
 * Over anything else (cards, bars, points): `useRemembered`, `findIn` and the same two controls.
 */
import { useCallback, useState } from "react"

import { useMessages, type GristColumnInfo } from "grist-widget-sdk"
import { XIcon } from "lucide-react"

import { stylesOf } from "@shared/grist/cell"
import { findMessages } from "@shared/grist/find-messages"
import { sourceOf, type Row } from "@shared/grist/rows"
import { Button } from "@shared/ui/button"
import { Input } from "@shared/ui/input"
import { NativeSelect, NativeSelectOption } from "@shared/ui/native-select"

/** What a person looks for: a text, and the values of one field. */
export type Find = { search: string; filter: { colId: string; values: string[] } | null }

export const NO_FIND: Find = { search: "", filter: null }

/** A field a filter can be on, when it is a Choice or a Choice List. `colId` is the name the widget's code reads it by. */
export type FindField = { colId: string; label: string; column?: GristColumnInfo }

/** Values a filter shows as buttons; past them, a list. */
const FILTER_BUTTONS = 8

/** Text as a search compares it: lower case, without accents. */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()
}

const texts = (saved: unknown): string[] | null => (Array.isArray(saved) ? saved.filter((v) => typeof v === "string") : null)

/** A find as it was kept, whatever was kept. */
export function parseFind(saved: unknown): Find {
  if (!saved || typeof saved !== "object") return NO_FIND
  const { search, filter } = saved as Partial<Find>
  const values = filter && typeof filter.colId === "string" ? texts(filter.values) : null
  return { search: typeof search === "string" ? search : "", filter: values && filter ? { colId: filter.colId, values } : null }
}

/**
 * What a person's find lets through, among `items`: those its search finds in `textOf`, among those with any of the
 * values it filters on. `valuesOf` gives an item's values in a field, as text.
 */
export function findIn<T>(
  find: Find,
  items: readonly T[],
  { fields, valuesOf, textOf }: { fields: readonly FindField[]; valuesOf: (item: T, colId: string) => readonly string[]; textOf: (item: T) => string },
) {
  const filterable = fields.filter((f, i, all) => (f.column?.type === "Choice" || f.column?.type === "ChoiceList") && all.findIndex((g) => g.colId === f.colId) === i)
  const filterField = filterable.find((f) => f.colId === find.filter?.colId) ?? null
  const chosen = filterField ? (find.filter?.values ?? []) : []
  const filterValues = filterField
    ? [...new Set([...(filterField.column ? stylesOf(filterField.column).keys() : []), ...items.flatMap((item) => valuesOf(item, filterField.colId))])]
    : []
  const search = fold(find.search.trim())
  const filtering = search !== "" || chosen.length > 0
  const matches = (item: T) => {
    if (chosen.length > 0 && !valuesOf(item, filterField!.colId).some((v) => chosen.includes(v))) return false
    return !search || fold(textOf(item)).includes(search)
  }
  return { filterable, filterField, filterValues, chosen, filtering, matches }
}

export type Found = Omit<ReturnType<typeof findIn>, "matches">

/**
 * Something of a person's own, kept in their browser under `key` and written back on each change; nothing is kept
 * without a key, or where the browser gives the widget no storage. `parse` and `blank` are the same at each render.
 */
export function useRemembered<V>(key: string | null, parse: (saved: unknown) => V, blank: (value: V) => boolean): [V, (value: V) => void] {
  const read = (): V => {
    try {
      return parse(key ? JSON.parse(localStorage.getItem(key) ?? "null") : null)
    } catch {
      // No storage (saved in the document, a private window, blocked site data): nothing remembered.
      return parse(null)
    }
  }
  const [state, setState] = useState(() => ({ key, value: read() }))
  // Another key: its own, read once.
  if (state.key !== key) setState({ key, value: read() })
  const set = useCallback(
    (value: V) => {
      setState({ key, value })
      if (!key) return
      try {
        if (blank(value)) localStorage.removeItem(key)
        else localStorage.setItem(key, JSON.stringify(value))
      } catch {
        // Not remembered: it still applies until the widget closes.
      }
    },
    [key, blank],
  )
  return [state.key === key ? state.value : read(), set]
}

const noFind = (find: Find) => !find.search && !find.filter

/**
 * A heart's rows under a person's search and filter, remembered per widget and table: the search looks in every
 * column as Grist writes it, and the filter is offered on each Choice and Choice List. `rows` is what they let through.
 */
export function useRowFind({ rows, columns, text }: { rows: readonly Row[]; columns: ReadonlyMap<string, GristColumnInfo>; text: (of: Row, column: string) => string }) {
  const tableId = rows.length ? sourceOf(rows[0]!)?.tableId : null
  const [find, onChange] = useRemembered(tableId ? `grist-widgets${location.pathname}find/${tableId}` : null, parseFind, noFind)
  const names = [...columns.keys()]
  const { matches, ...found } = findIn(find, rows, {
    fields: names.map((name) => ({ colId: name, label: columns.get(name)!.label?.trim() || name, column: columns.get(name) })),
    valuesOf: (row, name) => {
      const value: unknown = row[name]
      return Array.isArray(value) ? value.map(String) : value === null || value === undefined || value === "" ? [] : [String(value)]
    },
    textOf: (row) => names.map((name) => text(row, name)).join("\n"),
  })
  return { find, onChange, found, rows: found.filtering ? rows.filter(matches) : rows }
}

type Props<V extends Find> = {
  found: Found
  find: V
  onChange: (find: V) => void
  /** The widget's own words, in place of "Search" and "Show all". */
  labels?: { search?: string; showAll?: string }
}

/** In the header: the search, and the list of the fields to filter on. */
export function SearchAndFilter<V extends Find>({ found: { filterable, filterField }, find, onChange, labels }: Props<V>) {
  const t = useMessages(findMessages)
  return (
    <>
      <Input
        type="search"
        aria-label={labels?.search ?? t("search")}
        placeholder={t("searchPlaceholder")}
        value={find.search}
        onChange={(e) => onChange({ ...find, search: e.target.value })}
        className="h-8 w-44"
      />
      {filterable.length > 0 ? (
        <div className="w-40">
          <NativeSelect
            aria-label={t("filterBy")}
            value={filterField?.colId ?? ""}
            onChange={(e) => onChange({ ...find, filter: e.target.value ? { colId: e.target.value, values: [] } : null })}
          >
            <NativeSelectOption value="">{t("noFilter")}</NativeSelectOption>
            {filterable.map((f) => (
              <NativeSelectOption key={f.colId} value={f.colId}>
                {f.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      ) : null}
    </>
  )
}

/** Under the header, once there is something to filter: the values of the field chosen, and "Show all". */
export function FilterBar<V extends Find>({ found: { filterField, filterValues, chosen, filtering }, find, onChange, labels, className }: Props<V> & { className?: string }) {
  const t = useMessages(findMessages)
  if (!filterField && !filtering) return null
  return (
    <div className={className ?? "flex flex-wrap items-center gap-1.5"}>
      {filterField ? (
        <>
          <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{filterField.label}</span>
          {filterValues.length > FILTER_BUTTONS ? (
            <div className="w-40">
              <NativeSelect
                aria-label={filterField.label}
                value={chosen[0] ?? ""}
                onChange={(e) => onChange({ ...find, filter: { colId: filterField.colId, values: e.target.value ? [e.target.value] : [] } })}
              >
                <NativeSelectOption value="">{t("allValues")}</NativeSelectOption>
                {filterValues.map((v) => (
                  <NativeSelectOption key={v} value={v}>
                    {v}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
          ) : (
            <div role="group" aria-label={filterField.label} className="flex flex-wrap gap-1">
              {filterValues.map((v) => {
                const on = chosen.includes(v)
                return (
                  <Button
                    key={v}
                    size="xs"
                    variant={on ? "secondary" : "outline"}
                    aria-pressed={on}
                    onClick={() => onChange({ ...find, filter: { colId: filterField.colId, values: on ? chosen.filter((x) => x !== v) : [...chosen, v] } })}
                  >
                    {v}
                  </Button>
                )
              })}
            </div>
          )}
        </>
      ) : null}
      {filtering ? (
        <Button size="xs" variant="ghost" className="ml-auto" onClick={() => onChange({ ...find, ...NO_FIND })}>
          <XIcon />
          {labels?.showAll ?? t("showAll")}
        </Button>
      ) : null}
    </div>
  )
}
