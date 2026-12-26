/**
 * The door every record goes through on its way to Grist (ADR 0037). A value
 * as a widget reads it becomes what Grist stores, and a write that would lose
 * something is refused before it leaves: a value the column doesn't take,
 * which Grist would keep as text or as an error; a cell the access rules
 * hide, which nobody saw; a cell that changed since it was seen.
 */

import type { ReplicaTableColumnMetaLite } from "../helpers/build-replica-document"
import { GristNewRow, isCell, mapKeys, readGristCell, storeGristValue, type GristCell, type GristStored } from "../helpers/grist-cell"
import { plainText } from "../helpers/grist-cell-text"
import type { GristSeenRow, GristTableUpdateRecord } from "../types"
import { same } from "./rows"

/** A cell that a write was refused for. */
export type GristWriteCell = {
  /** Its row, or null for a new one. */
  rowId: number | null
  /** Its column, as the write named it. */
  column: string
  /** Why. */
  message: string
  /** What the cell holds now: for a conflict, the value to show beside the person's own. */
  now?: GristCell
}

/**
 * A write that didn't happen: nothing was written, not even the part that
 * could be. `reason` says why:
 *
 * - `"invalid"`: a column doesn't take the value, a formula computes it, or
 *   there is no such column;
 * - `"hidden"`: the access rules hide the cell from this person;
 * - `"conflict"`: the cell isn't as `seen` says: someone changed it;
 * - `"refused"`: Grist said no, in the words of `message`.
 *
 * `cells` names every cell at fault, but for `"refused"`.
 */
export class GristWriteError extends Error {
  override readonly name = "GristWriteError"

  constructor(
    readonly reason: "invalid" | "hidden" | "conflict" | "refused",
    readonly cells: readonly GristWriteCell[],
    message: string = cells.map((cell) => `${cell.column}: ${cell.message}`).join("; "),
    options?: ErrorOptions
  ) {
    super(message, options)
  }
}

/** @internal How a write to a row deleted meanwhile ends. */
export const ROW_GONE = "isn't in the table any more."

type Columns = ReadonlyMap<string, ReplicaTableColumnMetaLite>
type Fields = Record<string, unknown>

/**
 * @internal What a write is given, as it is at that moment. The door asks Grist before it writes, and a
 * date, a list or a dict that its owner changes meanwhile, for the next row, is another value.
 */
export function asGiven<T>(value: T): T {
  if (value instanceof Date) return new Date(value) as T
  if (Array.isArray(value)) return value.map((item: unknown) => asGiven(item)) as T
  if (typeof value !== "object" || value === null) return value
  // A new row is itself, and what no cell holds (an event, an element) is refused as it is.
  const made = Object.getPrototypeOf(value) as object | null
  return made && Object.getPrototypeOf(made) ? value : (mapKeys(value as Fields, asGiven) as T)
}

/** @internal A row as it was read, and what it held. */
export const seenAsGiven = ({ id, cells }: GristSeenRow): GristSeenRow => ({ id, cells: asGiven({ ...cells }) })

/** What `w.write()` gives its function: each names a table by its id, and its columns by theirs. */
export type GristWrites = {
  /** Adds a row, and gives it for a reference to it in the same write: the value of a Ref column to its table, and of nothing else. */
  add: (tableId: string, fields: Fields) => GristNewRow
  /** Updates a row. With `seen`, the row as it was read, not over what changed since. */
  update: (tableId: string, rowId: number, fields: Fields, options?: { seen?: GristSeenRow }) => void
  remove: (tableId: string, rowId: number) => void
}

/** @internal One change that a write asked for. */
export type GristChange = { tableId: string } & ({ does: "add"; row: GristNewRow; fields: Fields } | { does: "update"; id: number; fields: Fields; seen?: GristSeenRow } | { does: "remove"; id: number })

/** @internal The changes a function asks for, in its order. */
export function changesOf(make: (writes: GristWrites) => unknown): GristChange[] {
  const changes: GristChange[] = []
  let open = true
  const ask = (change: GristChange) => {
    if (!open) throw new Error("write(): its function has ended. Read what it needs before, and don't make it async.")
    if (typeof change.tableId !== "string" || !change.tableId) throw new Error(`write(): ${change.does}() takes a table's id first, and was given ${JSON.stringify(change.tableId)}.`)
    if (change.does !== "add" && !(Number.isInteger(change.id) && change.id > 0)) throw new Error(`write(): ${change.does}() takes the id of a row that is there, and was given ${JSON.stringify(change.id)}.`)
    changes.push(change)
  }
  const made = make({
    add(tableId, fields) {
      const row = new GristNewRow(tableId, -changes.length - 1)
      ask({ does: "add", tableId, row, fields: asGiven({ ...fields }) })
      return row
    },
    update: (tableId, id, fields, { seen } = {}) => ask({ does: "update", tableId, id, fields: asGiven({ ...fields }), seen: seen && seenAsGiven(seen) }),
    remove: (tableId, id) => ask({ does: "remove", tableId, id }),
  })
  open = false
  if (made instanceof Promise) throw new Error("write(): its function is async. Read what it needs before, and make the changes at once.")
  return changes
}

/**
 * The records with their values as Grist stores them. Undefined leaves a cell
 * as it is. `adds`: they are new rows, which can fill a column that the
 * access rules hide. Nothing says its type here, or that it exists: Grist
 * knows both, and is sent the value as it says it is. `made`: the new rows
 * of this write, the only ones a reference can point at.
 */
export function storeRecords<T extends { id?: number; fields?: Fields; require?: Fields }>(records: T[], columns: Columns, adds = false, made?: ReadonlySet<unknown>): T[] {
  const cells: GristWriteCell[] = []
  const store = (rowId: number | null, fields: Fields, check: (column: ReplicaTableColumnMetaLite | undefined) => string | false | undefined) => {
    const out: Fields = {}
    for (const [column, value] of Object.entries(fields)) {
      if (value === undefined) continue
      const meta = columns.get(column)
      const message = check(meta)
      const isMade = value instanceof GristNewRow && made?.has(value) && (!meta?.type || meta.type === `Ref:${value.table}`)
      const store: GristStored = message ? { ok: false, message } : isMade ? { ok: true, stored: value.id } : storeGristValue(value, meta?.type)
      if (store.ok) out[column] = store.stored
      else cells.push({ rowId, column, message: store.message })
    }
    return out
  }
  const writable = (column: ReplicaTableColumnMetaLite | undefined) =>
    column ? column.isFormula && column.formula && "a formula computes it" : !adds && "no such column, or the access rules hide it"
  const stored = records.map((record) => ({
    ...record,
    ...(record.fields && { fields: store(record.id ?? null, record.fields, writable) }),
    // What an upsert looks for may be a row's id, or what a formula gives.
    // One left undefined is looked for empty: without it, other rows would match.
    ...(record.require && { require: store(null, mapKeys(record.require, (value) => value ?? null), () => undefined) }),
  }))
  if (cells.length) throw new GristWriteError("invalid", cells)
  return stored
}

/**
 * The same cell, however each was read: both as their column reads them. A
 * widget that doesn't say its column's type reads "soon" in a date as text.
 */
function sameCell(a: GristCell, b: GristCell, type: string | undefined): boolean {
  const asColumn = (cell: GristCell) => {
    const store = storeGristValue(cell, undefined)
    return store.ok ? readGristCell(store.stored, type) : cell
  }
  return same(asColumn(a), asColumn(b))
}

/**
 * An update as Grist stores it. Refused over a cell that is hidden, or that
 * isn't as it was `seen`. `now`: the rows as Grist has them, encoded; what
 * isn't there isn't compared, and without `seen` Grist answers for a row that is gone.
 *
 * A cell given back as it was `seen`, or as it is `now`, is what the person
 * left alone in a record written whole: it is left as it is. A column is left
 * in every row or in none, since Grist takes a list only when its records
 * have the same fields. `set`: what the same write has set before in this row,
 * which isn't in `now`.
 */
export function storeUpdates(records: GristTableUpdateRecord[], columns: Columns, now: ReadonlyMap<number, Fields>, seen?: readonly GristSeenRow[], { made, set }: { made?: ReadonlySet<unknown>; set?: ReadonlySet<string> } = {}): GristTableUpdateRecord[] {
  const read = new Map(seen?.map((row) => [row.id, row.cells]))
  const typeOf = (column: string) => columns.get(column)?.type
  const cellNow = (id: number, column: string) => {
    const raw = now.get(id)?.[column]
    return raw === undefined ? undefined : readGristCell(raw, typeOf(column))
  }
  const left = [...new Set(records.flatMap(({ fields }) => Object.keys(fields)))].filter(
    (column) =>
      !set?.has(column) &&
      records.every(({ id, fields }) => {
        const [given, was] = [fields[column], read.get(id)?.[column] ?? cellNow(id, column)]
        return isCell(given) && isCell(was) && sameCell(given, was, typeOf(column))
      })
  )
  const leave = Object.fromEntries(left.map((column) => [column, undefined]))
  const stored = storeRecords(records.map((record) => ({ ...record, fields: { ...record.fields, ...leave } })), columns, false, made)
  const gone = seen && stored.find(({ id, fields }) => Object.keys(fields).length && !now.has(id))
  if (gone) throw new GristWriteError("refused", [], `Row ${gone.id} ${ROW_GONE}`)

  const found = { hidden: [] as GristWriteCell[], invalid: [] as GristWriteCell[], conflict: [] as GristWriteCell[] }
  for (const [i, { id: rowId, fields }] of stored.entries()) {
    for (const [column, value] of Object.entries(fields)) {
      const [type, cell, was] = [typeOf(column), cellNow(rowId, column), read.get(rowId)?.[column] as GristCell | undefined]
      if (!cell) continue
      if (cell.kind === "hidden") found.hidden.push({ rowId, column, message: "the access rules hide it", now: cell })
      else if (seen && !was) found.invalid.push({ rowId, column, message: "`seen` doesn't say what it was" })
      // Two people who write the same value lose nothing. A new row is no value anyone else wrote.
      else if (was && !sameCell(was, cell, type) && (records[i]!.fields[column] instanceof GristNewRow || !sameCell(cell, readGristCell(value, type), type))) {
        found.conflict.push({ rowId, column, message: `it changed meanwhile, and is now ${plainText(cell) || "empty"}`, now: cell })
      }
    }
  }
  for (const reason of ["hidden", "invalid", "conflict"] as const) if (found[reason].length) throw new GristWriteError(reason, found[reason])
  return stored
}
