/** Grouping and pivoting rows: pure functions, tested through the widget. */

import type { GristCell } from "grist-widget-sdk"

export type Aggregate = "sum" | "average" | "min" | "max"
export const AGGREGATES: readonly Aggregate[] = ["sum", "average", "min", "max"]

/** The total chosen in the widget's options, or the sum. */
export const readAggregate = (options: Record<string, unknown> | null): Aggregate => AGGREGATES.find((a) => a === options?.aggregate) ?? "sum"

/** A row as the widget reads it: its id, the values it falls under, the cell to total, and its label. */
export type Item = { id: number; groups: string[]; across: string[]; value: GristCell | undefined; label: string }

/** The key of a blank cell: its group is listed last. */
export const BLANK = ""

/** The cells a cell is grouped under: a list's items, else itself. */
export const itemsOf = (cell: GristCell | undefined): GristCell[] => (cell?.kind === "list" ? cell.value : cell?.kind === "refs" ? (cell.shown ?? [cell]) : cell ? [cell] : [])

/** The number each key is, for the keys that are one. */
export type Numbers = ReadonlyMap<string, number>

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" })

/** Keys in order: numbers by value, then text alphabetically, the blank one last. */
export function sortKeys(keys: Iterable<string>, numbers: Numbers): string[] {
  const rank = (key: string) => (key === BLANK ? 2 : numbers.has(key) ? 0 : 1)
  return [...new Set(keys)].sort((a, b) => rank(a) - rank(b) || (numbers.has(a) ? numbers.get(a)! - numbers.get(b)! : collator.compare(a, b)))
}

/** The aggregate of the numbers, or null when there are none. */
export function aggregate(cells: readonly (GristCell | undefined)[], fn: Aggregate): number | null {
  const nums = cells.flatMap((cell) => (cell?.kind === "number" ? cell.value : []))
  if (nums.length === 0) return null
  switch (fn) {
    case "sum":
      return nums.reduce((a, b) => a + b, 0)
    case "average":
      return nums.reduce((a, b) => a + b, 0) / nums.length
    case "min":
      return Math.min(...nums)
    case "max":
      return Math.max(...nums)
  }
}

export type Group = { key: string; items: Item[] }

export function groupItems(items: readonly Item[], numbers: Numbers): Group[] {
  const byKey = new Map<string, Item[]>()
  for (const item of items) for (const key of item.groups) byKey.set(key, [...(byKey.get(key) ?? []), item])
  return sortKeys(byKey.keys(), numbers).map((key) => ({ key, items: byKey.get(key)! }))
}

export type Pivot = {
  rows: string[]
  columns: string[]
  /** The rows of each cell, under `row\u0000column`. */
  cell: (row: string, column: string) => Item[]
  rowItems: (row: string) => Item[]
  columnItems: (column: string) => Item[]
  all: Item[]
}

export function pivotItems(items: readonly Item[], numbers: Numbers): Pivot {
  const cells = new Map<string, Item[]>()
  const rows = new Map<string, Set<Item>>()
  const columns = new Map<string, Set<Item>>()
  const add = <K>(map: Map<K, Set<Item>>, key: K, item: Item) => map.set(key, (map.get(key) ?? new Set()).add(item))
  for (const item of items) {
    for (const r of item.groups) {
      add(rows, r, item)
      for (const c of item.across) {
        const k = `${r}\u0000${c}`
        cells.set(k, [...(cells.get(k) ?? []), item])
        add(columns, c, item)
      }
    }
  }
  return {
    rows: sortKeys(rows.keys(), numbers),
    columns: sortKeys(columns.keys(), numbers),
    cell: (r, c) => cells.get(`${r}\u0000${c}`) ?? [],
    rowItems: (r) => [...(rows.get(r) ?? [])],
    columnItems: (c) => [...(columns.get(c) ?? [])],
    all: [...items],
  }
}
