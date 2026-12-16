/** The board's columns: the saved order first, then any other status in the order rows use it. */
export function boardColumns(order: readonly string[], statuses: readonly string[]): string[] {
  const seen = new Set<string>()
  const columns: string[] = []
  for (const status of [...order, ...statuses]) {
    if (seen.has(status)) continue
    seen.add(status)
    columns.push(status)
  }
  return columns
}

/** The column order saved in the widget's options, or none. */
export function readOrder(options: Record<string, unknown> | null): string[] {
  const saved = options?.columns
  return Array.isArray(saved) ? saved.filter((c): c is string => typeof c === "string") : []
}

/** The columns collapsed to their name and count, saved in the widget's options (#169). */
export function readCollapsed(options: Record<string, unknown> | null): string[] {
  const saved = options?.collapsed
  return Array.isArray(saved) ? saved.filter((c): c is string => typeof c === "string") : []
}

/** The columns hidden from the board, saved in the widget's options. */
export function readHidden(options: Record<string, unknown> | null): string[] {
  const saved = options?.hidden
  return Array.isArray(saved) ? saved.filter((c): c is string => typeof c === "string") : []
}

/** Each column's limit of cards (WIP), saved in the widget's options: a whole number above 0 (#169). */
export function readLimits(options: Record<string, unknown> | null): Record<string, number> {
  const saved = options?.limits
  const limits: Record<string, number> = {}
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) return limits
  for (const [status, limit] of Object.entries(saved)) if (Number.isInteger(limit) && (limit as number) > 0) limits[status] = limit as number
  return limits
}

/**
 * `columns` with `status` moved one place left (-1) or right (1) among those
 * the board shows, over any `hidden` ones on the way, kept within the board.
 */
export function moveColumn(columns: readonly string[], status: string, delta: -1 | 1, hidden: readonly string[] = []): string[] {
  const from = columns.indexOf(status)
  if (from < 0) return [...columns]
  let to = from + delta
  while (to >= 0 && to < columns.length && hidden.includes(columns[to]!)) to += delta
  if (to < 0 || to >= columns.length) return [...columns]
  const next = [...columns]
  next.splice(from, 1)
  next.splice(to, 0, status)
  return next
}

/** The column next to `status` in direction `delta`, or null at the edge. */
export function neighbour(columns: readonly string[], status: string, delta: -1 | 1): string | null {
  const i = columns.indexOf(status) + delta
  return i >= 0 && i < columns.length ? columns[i] : null
}

/**
 * Columns of the document that two of the widget's fields are mapped to at
 * once, with those fields. Reads work either way, but Grist can't tell which
 * field a write to that column is for, and drops it without an error.
 */
export function mappingCollisions(mappings: Record<string, unknown> | null | undefined): { column: string; fields: string[] }[] {
  const byColumn = new Map<string, string[]>()
  for (const [field, column] of Object.entries(mappings ?? {})) {
    if (typeof column !== "string" || !column) continue
    byColumn.set(column, [...(byColumn.get(column) ?? []), field])
  }
  return [...byColumn].filter(([, fields]) => fields.length > 1).map(([column, fields]) => ({ column, fields }))
}

/** A card's place: its row id and its Position, when it has one. */
export type Placed = { id: number; position: number | null }

/** A column's cards in their order: by Position (cards without one last), then as the rows come. */
export function inOrder<T extends Placed>(cards: readonly T[]): T[] {
  return cards
    .map((card, i) => ({ card, i }))
    .sort((a, b) => (a.card.position ?? Number.POSITIVE_INFINITY) - (b.card.position ?? Number.POSITIVE_INFINITY) || a.i - b.i)
    .map(({ card }) => card)
}

/**
 * The Position for a card put before `beforeId` in `column` (its cards in
 * order, the moved card left out), or at its end when `beforeId` is null: a
 * number between its neighbours', so no other row is rewritten. Cards
 * without a Position sort last, so a card put among them goes after the
 * last one that has one.
 */
export function positionAt(column: readonly Placed[], beforeId: number | null): number {
  const found = beforeId === null ? -1 : column.findIndex((c) => c.id === beforeId)
  const at = found < 0 ? column.length : found
  const prev = column[at - 1]?.position ?? null
  const next = column[at]?.position ?? null
  if (prev !== null && next !== null) return (prev + next) / 2
  if (prev !== null) return prev + 1
  if (next !== null) return next - 1
  const known = column.map((c) => c.position).filter((p): p is number => p !== null)
  return known.length > 0 ? Math.max(...known) + 1 : 1
}

/** The card panel's fields, set in the widget's settings: their order, and the ones hidden from it. */
export type FormFields = { order: string[]; hidden: string[] }

const strings = (saved: unknown): string[] => (Array.isArray(saved) ? saved.filter((c): c is string => typeof c === "string") : [])

export function readFormFields(options: Record<string, unknown> | null): FormFields {
  return { order: strings(options?.formOrder), hidden: strings(options?.formHidden) }
}

/** The table's columns as the panel lists them: the saved order first, then the others in the table's order. */
export function formOrder(colIds: readonly string[], order: readonly string[]): string[] {
  return boardColumns(order.filter((c) => colIds.includes(c)), colIds)
}
