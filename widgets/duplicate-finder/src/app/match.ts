import { gristCellText, type GristCell, type GristRow } from "grist-widget-sdk"

/** Grouping rows that are the same on their keys, exactly or approximately. */

export type Mode = "exact" | "close"

/** A text as it is compared: no case, accents, punctuation or extra spaces. */
const normalize = (text: string): string =>
  text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()

/**
 * What a cell is compared by: its words loosely, any other value exactly
 * (-50 isn't 50), which `exact` is given too, and a reference by what it
 * shows. Null for one that says nothing, hidden or an error: it is the same
 * as no other.
 */
function keyOf(cell: GristCell | undefined, exact: string[]): string | null {
  if (!cell) return null
  const exactly = (text: string) => (exact.push(text), text)
  switch (cell.kind) {
    case "empty":
      return ""
    case "text":
      return normalize(cell.value)
    case "misfit":
      return normalize(cell.text)
    case "list": {
      const items = cell.value.map((item) => keyOf(item, exact))
      return items.includes(null) ? null : items.join(" ")
    }
    case "ref":
      return keyOf(cell.shown, exact) || exactly(`#${cell.value}`)
    case "refs":
      return cell.value.map((id, i) => keyOf(cell.shown?.[i], exact) || exactly(`#${id}`)).join(" ")
    case "datetime":
      return exactly(cell.value.toISOString())
    case "hidden":
    case "error":
    case "pending":
      return null
  }
  return exactly(gristCellText(cell, { type: "Any" }))
}

/** Jaro-Winkler similarity, 0 (nothing alike) to 1 (the same). */
export function similarity(a: string, b: string): number {
  if (a === b) return 1
  if (!a || !b) return 0
  const range = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1)
  const aHit = new Array<boolean>(a.length).fill(false)
  const bHit = new Array<boolean>(b.length).fill(false)
  let matches = 0
  for (let i = 0; i < a.length; i++) {
    for (let j = Math.max(0, i - range); j < Math.min(b.length, i + range + 1); j++) {
      if (bHit[j] || a[i] !== b[j]) continue
      aHit[i] = bHit[j] = true
      matches++
      break
    }
  }
  if (!matches) return 0
  let k = 0
  let swaps = 0
  for (let i = 0; i < a.length; i++) {
    if (!aHit[i]) continue
    while (!bHit[k]) k++
    if (a[i] !== b[k]) swaps++
    k++
  }
  const jaro = (matches / a.length + matches / b.length + (matches - swaps / 2) / matches) / 3
  let prefix = 0
  while (prefix < Math.min(4, a.length, b.length) && a[prefix] === b[prefix]) prefix++
  return jaro + prefix * 0.1 * (1 - jaro)
}

/** How alike two keys must be, in approximate mode. */
export const CLOSE = 0.92
/** In approximate mode, each key is compared with this many neighbours in sorted order. */
const WINDOW = 8

/**
 * The groups of two or more rows that are the same on `keys`, each in the
 * rows' order. Exact mode groups equal normalised keys; approximate mode
 * also joins keys whose words are alike enough, comparing each with its
 * neighbours in sorted order, and in the order of the reversed key (a typo at
 * the start).
 */
export function findGroups(rows: readonly GristRow[], keys: readonly string[], mode: Mode): GristRow[][] {
  const keyed = rows.flatMap((row) => {
    const exact = keys.map((): string[] => [])
    const parts = keys.map((k, i) => keyOf(row.cells[k], exact[i]!))
    return parts.includes(null) || !parts.some(Boolean) ? [] : [{ row, key: parts.join(" | "), exact: exact.join(" | ") }]
  })
  const parent = keyed.map((_, i) => i)
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i]!)))
  const join = (i: number, j: number) => {
    const a = root(i)
    const b = root(j)
    if (a !== b) parent[Math.max(a, b)] = Math.min(a, b)
  }

  const byKey = new Map<string, number>()
  keyed.forEach((x, i) => {
    const first = byKey.get(x.key)
    if (first === undefined) byKey.set(x.key, i)
    else join(first, i)
  })

  if (mode === "close") {
    const distinct = [...byKey]
    for (const order of [(s: string) => s, (s: string) => [...s].reverse().join("")]) {
      const sorted = distinct.map(([key, i]) => ({ sort: order(key), key, i })).sort((a, b) => (a.sort < b.sort ? -1 : a.sort > b.sort ? 1 : 0))
      for (let i = 0; i < sorted.length; i++) {
        for (let j = i + 1; j < Math.min(sorted.length, i + 1 + WINDOW); j++) {
          const [a, b] = [sorted[i]!, sorted[j]!]
          if (keyed[a.i]!.exact === keyed[b.i]!.exact && similarity(a.key, b.key) >= CLOSE) join(a.i, b.i)
        }
      }
    }
  }

  const groups = new Map<number, GristRow[]>()
  keyed.forEach((x, i) => {
    const r = root(i)
    const list = groups.get(r)
    if (list) list.push(x.row)
    else groups.set(r, [x.row])
  })
  return [...groups.values()].filter((g) => g.length > 1)
}

/** The row to keep by default: the most filled cells, then the first. */
export function defaultKeep(group: readonly GristRow[]): number {
  const filled = (row: GristRow) => Object.values(row.cells).filter((cell) => cell.kind !== "empty").length
  return group.map((row) => ({ id: row.id, n: filled(row) })).reduce((best, row) => (row.n > best.n ? row : best)).id
}
