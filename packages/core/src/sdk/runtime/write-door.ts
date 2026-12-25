/**
 * The door every record goes through on its way to Grist (ADR 0037). A value
 * as a widget reads it becomes what Grist stores, and a write that would lose
 * something is refused before it leaves: a value the column doesn't take,
 * which Grist would keep as text or as an error; a cell the access rules
 * hide, which nobody saw; a cell that changed since it was seen.
 */

import type { ReplicaTableColumnMetaLite } from "../helpers/build-replica-document"
import { readGristCell, storeGristValue, type GristCell, type GristStored } from "../helpers/grist-cell"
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

type Columns = ReadonlyMap<string, ReplicaTableColumnMetaLite>
type Fields = Record<string, unknown>

/** The records with their values as Grist stores them. Undefined leaves a cell as it is. */
export function storeRecords<T extends { id?: number; fields?: Fields; require?: Fields }>(records: T[], columns: Columns): T[] {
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
  const writable = (column: ReplicaTableColumnMetaLite | undefined) => (column ? column.isFormula && column.formula && "a formula computes it" : "no such column")
  const stored = records.map((record) => ({
    ...record,
    ...(record.fields && { fields: store(record.id ?? null, record.fields, writable) }),
    // What an upsert looks for may be a row's id, or what a formula gives.
    ...(record.require && { require: store(null, record.require, () => undefined) }),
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
