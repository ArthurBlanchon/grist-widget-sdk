/**
 * The door every record goes through on its way to Grist (ADR 0037). A value
 * as a widget reads it becomes what Grist stores, and a write that would lose
 * something is refused before it leaves: a value the column doesn't take,
 * which Grist would keep as text or as an error; a cell the access rules
 * hide, which nobody saw; a cell that changed since it was seen.
 */

import type { ReplicaTableColumnMetaLite } from "../helpers/build-replica-document"
import { isCell, mapKeys, readGristCell, storeGristValue, type GristCell, type GristStored } from "../helpers/grist-cell"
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

/** @internal What an update that the door can't check is told. */
export const AROUND = "applyActions() writes there, unchecked"

type Columns = ReadonlyMap<string, ReplicaTableColumnMetaLite>
type Fields = Record<string, unknown>

/**
 * The records with their values as Grist stores them. Undefined leaves a cell
 * as it is. `adds`: they are new rows, which can fill a column that the
 * access rules hide. Nothing says its type here, or that it exists: Grist
 * knows both, and is sent the value as it says it is.
 */
export function storeRecords<T extends { id?: number; fields?: Fields; require?: Fields }>(records: T[], columns: Columns, adds = false): T[] {
  const cells: GristWriteCell[] = []
  const store = (rowId: number | null, fields: Fields, check: (column: ReplicaTableColumnMetaLite | undefined) => string | false | undefined) => {
    const out: Fields = {}
    for (const [column, value] of Object.entries(fields)) {
      if (value === undefined) continue
      const meta = columns.get(column)
      const message = check(meta)
      const store: GristStored = message ? { ok: false, message } : storeGristValue(value, meta?.type)
      if (store.ok) out[column] = store.stored
      else cells.push({ rowId, column, message: store.message })
    }
    return out
  }
  const writable = (column: ReplicaTableColumnMetaLite | undefined) =>
    column ? column.isFormula && column.formula && "a formula computes it" : !adds && `no such column, or the access rules hide it: ${AROUND}`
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

/** The same cell, whichever way each was read. */
function sameCell(a: GristCell, b: GristCell, type: string | undefined): boolean {
  const [x, y] = [storeGristValue(a, type), storeGristValue(b, type)]
  return x.ok && y.ok ? same(x.stored, y.stored) : a.kind === b.kind && plainText(a) === plainText(b)
}

/**
 * The records without the cells they give back as they were `seen`, or as they
 * are `now`: in a record that was read and is written whole, what the person
 * left alone. A column goes from every row or from none, since Grist takes a
 * list only when its records have the same fields.
 */
export function changedRecords(records: GristTableUpdateRecord[], columns: Columns, now: ReadonlyMap<number, Fields>, seen?: readonly GristSeenRow[]): GristTableUpdateRecord[] {
  const read = new Map(seen?.map((row) => [row.id, row.cells]))
  const left = (column: string) =>
    records.every(({ id, fields }) => {
      const [given, raw, type] = [fields[column], now.get(id)?.[column], columns.get(column)?.type]
      const was = read.get(id)?.[column] ?? (raw === undefined ? null : readGristCell(raw, type))
      return isCell(given) && isCell(was) && sameCell(given, was, type)
    })
  const leave = new Set(records.flatMap(({ fields }) => Object.keys(fields)).filter(left))
  return leave.size ? records.map(({ id, fields }) => ({ id, fields: Object.fromEntries(Object.entries(fields).filter(([column]) => !leave.has(column))) })) : records
}

/**
 * Refuses a write over a cell that is hidden, or that isn't as it was `seen`.
 * `now`: the rows as Grist has them, encoded; what isn't there isn't compared,
 * and Grist answers for a row that is gone.
 */
export function checkRecords(records: GristTableUpdateRecord[], columns: Columns, now: ReadonlyMap<number, Fields>, seen?: readonly GristSeenRow[]): void {
  const found = { hidden: [] as GristWriteCell[], invalid: [] as GristWriteCell[], conflict: [] as GristWriteCell[] }
  const read = new Map(seen?.map((row) => [row.id, row.cells]))
  for (const { id: rowId, fields } of records) {
    const before = read.get(rowId)
    for (const column of Object.keys(fields)) {
      const raw = now.get(rowId)?.[column]
      if (raw === undefined) continue
      const type = columns.get(column)?.type
      const cell = readGristCell(raw, type)
      const was = before?.[column] as GristCell | undefined
      if (cell.kind === "hidden") found.hidden.push({ rowId, column, message: "the access rules hide it", now: cell })
      else if (seen && !was) found.invalid.push({ rowId, column, message: "`seen` doesn't say what it was" })
      // Two people who write the same value lose nothing.
      else if (was && !sameCell(was, cell, type) && !sameCell(cell, readGristCell(fields[column], type), type)) {
        found.conflict.push({ rowId, column, message: `it changed meanwhile, and is now ${plainText(cell) || "empty"}`, now: cell })
      }
    }
  }
  for (const reason of ["hidden", "invalid", "conflict"] as const) if (found[reason].length) throw new GristWriteError(reason, found[reason])
}
