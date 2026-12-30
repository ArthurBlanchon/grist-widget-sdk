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
import { useCallback, useMemo, useState } from "react"

import { gristCellText, useMessages, type GristCell, type GristColumnInfo } from "grist-widget-sdk"
import { CheckIcon, ChevronDownIcon, XIcon } from "lucide-react"

import { stylesOf } from "@shared/grist/cell"
import { findMessages } from "@shared/grist/find-messages"
import { sourceOf, type Row } from "@shared/grist/rows"
import { Button } from "@shared/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@shared/ui/dialog"
import { Input } from "@shared/ui/input"
import { NativeSelect, NativeSelectOption } from "@shared/ui/native-select"

/** The values of one field a person keeps. */
export type FindFilter = { colId: string; values: string[] }

/** What a person looks for: a text, and the values of some fields. */
export type Find = { search: string; filters: FindFilter[] }

export const NO_FIND: Find = { search: "", filters: [] }

/** A field a filter can be on, when it is a Choice, a Choice List, a Reference or a Reference List. `colId` is the name the widget's code reads it by. */
export type FindField = { colId: string; label: string; column?: GristColumnInfo }

/** Values a filter shows as buttons; past them, a list to search. */
const FILTER_BUTTONS = 8
/** Values a list to search shows at once: more is a search to narrow. */
const VALUES_LISTED = 50

/** Text as a search compares it: lower case, without accents. */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()
}

const texts = (saved: unknown): string[] | null => (Array.isArray(saved) ? saved.filter((v) => typeof v === "string") : null)

/** A find as it was kept, whatever was kept: before there were several filters, `filter` held the one. */
export function parseFind(saved: unknown): Find {
  if (!saved || typeof saved !== "object") return NO_FIND
  const { search, filters, filter } = saved as { search?: unknown; filters?: unknown; filter?: unknown }
  const kept = (Array.isArray(filters) ? filters : filter ? [filter] : []).flatMap((one: unknown): FindFilter[] => {
    const { colId, values } = (one && typeof one === "object" ? one : {}) as Partial<FindFilter>
    const list = texts(values)
    return typeof colId === "string" && list ? [{ colId, values: list }] : []
  })
  return { search: typeof search === "string" ? search : "", filters: kept.filter((f, i) => kept.findIndex((g) => g.colId === f.colId) === i) }
}

/** A cell's values as a filter offers them: each choice of a list, each row a reference names, as Grist writes it; none for an empty or hidden cell. */
export function cellValues(cell: GristCell | undefined): string[] {
  if (!cell || cell.kind === "empty" || cell.kind === "hidden" || cell.kind === "pending") return []
  const all = cell.kind === "list" ? cell.value.map((item) => gristCellText(item)) : cell.kind === "refs" && cell.shown ? cell.shown.map((item) => gristCellText(item)) : [gristCellText(cell)]
  return all.filter((value) => value !== "")
}

const FILTERABLE = /^(Choice|ChoiceList|Ref|RefList)\b/

/**
 * What a person's find lets through, among `items`: those its search finds in `textOf`, among those that have, for
 * each of its filters, any of the values kept. `valuesOf` gives an item's values in a field, as text.
 */
export function findIn<T>(
  find: Find,
  items: readonly T[],
  { fields, valuesOf, textOf }: { fields: readonly FindField[]; valuesOf: (item: T, colId: string) => readonly string[]; textOf: (item: T) => string },
) {
  const filterable = fields.filter((f, i, all) => FILTERABLE.test(f.column?.type ?? "") && all.findIndex((g) => g.colId === f.colId) === i)
  /** The filters on a field that is still there, each with every value to offer: the column's choices, then what the items hold. */
  const filters = find.filters.flatMap(({ colId, values: chosen }) => {
    const field = filterable.find((f) => f.colId === colId)
    if (!field) return []
    const held = new Set(items.flatMap((item) => valuesOf(item, colId)))
    const choices = field.column?.type?.startsWith("Choice") ? [...stylesOf(field.column).keys()] : []
    const values = [...new Set([...choices, ...[...held].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))])]
    return [{ field, values, chosen }]
  })
  const kept = filters.filter(({ chosen }) => chosen.length > 0).map(({ field, chosen }) => ({ colId: field.colId, chosen: new Set(chosen) }))
  const search = fold(find.search.trim())
  const filtering = search !== "" || kept.length > 0
  const matches = (item: T) => kept.every(({ colId, chosen }) => valuesOf(item, colId).some((v) => chosen.has(v))) && (!search || fold(textOf(item)).includes(search))
  return { filterable, filters, filtering, matches }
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

const noFind = (find: Find) => !find.search && !find.filters.length

/**
 * A heart's rows under a person's search and filter, remembered per widget and table: the search looks in every
 * column as Grist writes it, and a filter is offered on each Choice, Choice List, Reference and Reference List. `rows` is what they let through.
 */
export function useRowFind({ rows, columns, text }: { rows: readonly Row[]; columns: ReadonlyMap<string, GristColumnInfo>; text: (of: Row, column: string) => string }) {
  const tableId = rows.length ? sourceOf(rows[0]!)?.tableId : null
  const [find, onChange] = useRemembered(tableId ? `grist-widgets${location.pathname}find/${tableId}` : null, parseFind, noFind)
  const names = [...columns.keys()]
  const { matches, ...found } = findIn(find, rows, {
    fields: names.map((name) => ({ colId: name, label: columns.get(name)!.label?.trim() || name, column: columns.get(name) })),
    valuesOf: (row, name) => cellValues(row.cells[name]),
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

/** In the header: the search, and the list of the fields a filter can be added on. */
export function SearchAndFilter<V extends Find>({ found: { filterable, filters }, find, onChange, labels }: Props<V>) {
  const t = useMessages(findMessages)
  const free = filterable.filter((f) => !filters.some(({ field }) => field.colId === f.colId))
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
      {free.length > 0 ? (
        <div className="w-40">
          {/* It always shows "Filter by": choosing a field adds its filter under the header. */}
          <NativeSelect aria-label={t("filterBy")} value="" onChange={(e) => e.target.value && onChange({ ...find, filters: [...find.filters, { colId: e.target.value, values: [] }] })}>
            <NativeSelectOption value="">{filters.length ? t("addFilter") : t("filterBy")}</NativeSelectOption>
            {free.map((f) => (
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

/** Under the header, once there is something to filter: each filter with its values and a button to remove it, then "Show all". */
export function FilterBar<V extends Find>({ found: { filters, filtering }, find, onChange, labels, className }: Props<V> & { className?: string }) {
  const t = useMessages(findMessages)
  if (!filters.length && !filtering) return null
  const keep = (colId: string, values: string[]) => onChange({ ...find, filters: find.filters.map((f) => (f.colId === colId ? { colId, values } : f)) })
  return (
    <div className={className ?? "flex flex-wrap items-center gap-x-3 gap-y-1.5"}>
      {filters.map(({ field, values, chosen }) => (
        <div key={field.colId} role="group" aria-label={field.label} className="flex flex-wrap items-center gap-1">
          {/* The name and its cross stay together, ahead of the values: the cross never goes alone on a line. */}
          <span className="flex items-center text-xs font-medium tracking-wide whitespace-nowrap text-muted-foreground uppercase">
            {field.label}
            <Button size="icon-xs" variant="ghost" aria-label={t("removeFilter", { name: field.label })} onClick={() => onChange({ ...find, filters: find.filters.filter((f) => f.colId !== field.colId) })}>
              <XIcon />
            </Button>
          </span>
          {values.length > FILTER_BUTTONS ? (
            <ValuePicker label={field.label} values={values} chosen={chosen} onChange={(next) => keep(field.colId, next)} />
          ) : (
            values.map((v) => {
              const on = chosen.includes(v)
              return (
                <Button key={v} size="xs" variant={on ? "secondary" : "outline"} aria-pressed={on} onClick={() => keep(field.colId, on ? chosen.filter((x) => x !== v) : [...chosen, v])}>
                  {v}
                </Button>
              )
            })
          )}
        </div>
      ))}
      {filtering ? (
        <Button size="xs" variant="ghost" className="ml-auto" onClick={() => onChange({ ...find, ...NO_FIND })}>
          <XIcon />
          {labels?.showAll ?? t("showAll")}
        </Button>
      ) : null}
    </div>
  )
}

/** A filter's values past what fits as buttons: a list to search, where several are kept. It lists the first fifty that match. */
function ValuePicker({ label, values, chosen, onChange }: { label: string; values: readonly string[]; chosen: readonly string[]; onChange: (chosen: string[]) => void }) {
  const t = useMessages(findMessages)
  const [query, setQuery] = useState("")
  const q = fold(query.trim())
  // Those kept come first, so that what is filtered on is in sight without a search.
  const matching = useMemo(() => [...values.filter((v) => chosen.includes(v)), ...values.filter((v) => !chosen.includes(v))].filter((v) => !q || fold(v).includes(q)), [values, chosen, q])
  return (
    <Dialog onOpenChange={(open) => open || setQuery("")}>
      <DialogTrigger render={<Button size="xs" variant={chosen.length ? "secondary" : "outline"} aria-label={`${label}: ${chosen.length ? chosen.join(", ") : t("allValues")}`} />}>
        <span className="max-w-40 truncate">{chosen.length === 0 ? t("allValues") : chosen.length === 1 ? chosen[0] : t("chosen", { n: chosen.length })}</span>
        <ChevronDownIcon />
      </DialogTrigger>
      <DialogContent className="gap-2">
        <DialogHeader>
          <DialogTitle>{label}</DialogTitle>
        </DialogHeader>
        <Input type="search" autoFocus aria-label={t("searchValues", { name: label })} placeholder={t("searchPlaceholder")} value={query} onChange={(e) => setQuery(e.target.value)} className="h-8" />
        <div role="group" aria-label={label} className="flex max-h-64 flex-col overflow-y-auto">
          {matching.slice(0, VALUES_LISTED).map((v) => {
            const on = chosen.includes(v)
            return (
              <Button key={v} size="sm" variant="ghost" aria-pressed={on} className="justify-start" onClick={() => onChange(on ? chosen.filter((x) => x !== v) : [...chosen, v])}>
                <CheckIcon className={on ? "" : "invisible"} />
                <span className="truncate">{v}</span>
              </Button>
            )
          })}
          {matching.length === 0 ? <p className="p-2 text-xs text-muted-foreground">{t("noValue")}</p> : null}
        </div>
        {matching.length > VALUES_LISTED ? <p className="text-xs text-muted-foreground">{t("moreValues", { n: matching.length - VALUES_LISTED })}</p> : null}
        {chosen.length ? (
          <Button size="xs" variant="ghost" className="self-start" onClick={() => onChange([])}>
            {t("allValues")}
          </Button>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
