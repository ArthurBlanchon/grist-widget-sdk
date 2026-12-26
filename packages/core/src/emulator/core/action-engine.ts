/**
 * Pure action engine: applies Grist user actions to an
 * {@link EmulatorDocumentState} and emits the resulting events on the bus.
 *
 * This is the single place where state mutates. Every API impl ultimately
 * routes through `applyUserActions` so behaviour is consistent regardless of
 * the surface (`grist.docApi.applyUserActions`, `selectedTable.create`,
 * `setCursorPos`, etc.).
 *
 * Supported user actions:
 *   - AddRecord, BulkAddRecord
 *   - UpdateRecord, BulkUpdateRecord
 *   - RemoveRecord, BulkRemoveRecord
 *   - BulkAddOrUpdateRecord
 *   - AddColumn, RemoveColumn, RenameColumn, ModifyColumn
 *   - AddTable, RemoveTable, RenameTable
 *
 * An action it doesn't know is refused as not modelled, never silently done.
 */

import { emptyCell, notModelled, storeCell } from "./cells"
import { evaluateFormulas, findRow, findRowIndex, getTable, nextRowId } from "./document"
import type { EventBus } from "./event-bus"
import type { GristReplicaRow } from "../../sdk/types"
import type { EmulatorColumn, EmulatorDocumentState, EmulatorTable } from "./types"

/** A user action the emulator refused: as Grist does, in its words, or because it doesn't model it. */
export class EmulatorActionError extends Error {
  constructor(
    /** The user action. */
    public readonly action: unknown,
    message: string
  ) {
    super(message)
    this.name = "EmulatorActionError"
  }
}

export type ApplyUserActionResult = {
  /** Result mirroring Grist's `applyUserActions`: per-action retValues. */
  retValues: unknown[]
  /** Tables that received row-level changes (de-duped). */
  changedTableIds: string[]
}

export function applyUserActions(
  state: EmulatorDocumentState,
  bus: EventBus,
  actions: unknown[][]
): ApplyUserActionResult {
  const retValues: unknown[] = []
  const changed = new Set<string>()
  const undo = checkpoint(state)
  const temporary: TemporaryIds = new Map()

  for (const action of actions) {
    bus.emit({ type: "user-action", action })
    try {
      const value = applySingle(state, withRealIds(state, action, temporary), changed)
      retValues.push(value)
      keepIds(action, value, temporary)
    } catch (err) {
      undo()
      throw new EmulatorActionError(action, err instanceof Error ? err.message : String(err))
    }
  }

  for (const tableId of changed) {
    bus.emit({ type: "data-change", tableId })
  }

  return { retValues, changedTableIds: [...changed] }
}

/** The document as it is now, to come back to: Grist applies none of the actions when it refuses one. */
function checkpoint(state: EmulatorDocumentState): () => void {
  const selection = { ...state.selection }
  const tables = [...state.tables].map(([id, table]) => ({
    id,
    table,
    was: { ...table, columns: { ...table.columns }, rows: table.rows.map((row) => ({ ...row })) },
  }))
  return () => {
    Object.assign(state.selection, selection)
    state.tables.clear()
    for (const { id, table, was } of tables) state.tables.set(id, Object.assign(table, was))
  }
}

/** The ids of the rows added so far under a number below zero, by table: later actions name these rows by it. */
type TemporaryIds = Map<string, Map<unknown, number>>

/** The action with the real ids in place of the temporary ones: the rows it is about, and its references. */
function withRealIds(state: EmulatorDocumentState, action: unknown[], temporary: TemporaryIds): unknown[] {
  const [name, tableId, rows, values, ...rest] = action
  if (!/^(Bulk)?(Add|Update|Remove)Record$/.test(String(name))) return action
  const real = (table: string, id: unknown) => temporary.get(table)?.get(id) ?? id
  const rowOf = (id: unknown) => (/Add/.test(String(name)) ? (typeof id === "number" && id < 0 ? null : id) : real(String(tableId), id))
  const columns = state.tables.get(String(tableId))?.columns
  const valueOf = (column: string, value: unknown) => {
    const [base, table = ""] = (columns?.[column]?.type ?? "").split(":")
    if (base === "Ref") return real(table, value)
    return base === "RefList" && Array.isArray(value) ? value.map((item) => real(table, item)) : value
  }
  const bulk = String(name).startsWith("Bulk")
  const stored = values && Object.fromEntries(Object.entries(values as Columnar).map(([column, value]) => [column, bulk ? value.map((one) => valueOf(column, one)) : valueOf(column, value)]))
  return [name, tableId, Array.isArray(rows) ? rows.map(rowOf) : rowOf(rows), stored, ...rest]
}

/** What Grist gave the rows that an action added under a temporary id. */
function keepIds([name, tableId, rows]: unknown[], given: unknown, temporary: TemporaryIds): void {
  if (name !== "AddRecord" && name !== "BulkAddRecord") return
  const ids = temporary.get(String(tableId)) ?? new Map<unknown, number>()
  temporary.set(String(tableId), ids)
  const real = [given].flat() as number[]
  for (const [i, id] of [rows].flat().entries()) if (typeof id === "number" && id < 0) ids.set(id, real[i]!)
}

function applySingle(
  state: EmulatorDocumentState,
  action: unknown[],
  changed: Set<string>
): unknown {
  const [name, ...args] = action
  switch (name) {
    case "AddRecord": {
      const [tableId, rowId, values] = args
      return bulkAddRecord(state, [tableId, [rowId], columnsOfOne(values)], changed)[0]
    }
    case "BulkAddRecord":
      return bulkAddRecord(state, args, changed)
    case "UpdateRecord": {
      const [tableId, rowId, values] = args
      return bulkUpdateRecord(state, [tableId, [rowId], columnsOfOne(values)], changed)
    }
    case "BulkUpdateRecord":
      return bulkUpdateRecord(state, args, changed)
    case "BulkAddOrUpdateRecord":
      return bulkAddOrUpdateRecord(state, args, changed)
    case "RemoveRecord":
      return removeRecord(state, args, changed)
    case "BulkRemoveRecord":
      return bulkRemoveRecord(state, args, changed)
    case "AddColumn":
      return addColumn(state, args)
    case "AddVisibleColumn":
      // The emulator has no concept of section view fields, so the "visible"
      // part of `AddVisibleColumn` is a no-op here. We still create the
      // column so widgets that issue this user action (the higher-level form
      // recommended by Grist for "add a column to the active view") work
      // identically against the emulator.
      return addColumn(state, args)
    case "RemoveColumn":
      return removeColumn(state, args, changed)
    case "RenameColumn":
      return renameColumn(state, args, changed)
    case "ModifyColumn":
      return modifyColumn(state, args, changed)
    case "AddTable":
      return addTable(state, args)
    case "RemoveTable":
      return removeTable(state, args)
    case "RenameTable":
      return renameTable(state, args)
    default:
      throw notModelled(`the user action ${String(name)}`)
  }
}

// ---------- row ops ----------

type Columnar = Record<string, unknown[]>

/** One row's values as a bulk action has them. A key with no value is left out, as Grist never gets it. */
function columnsOfOne(values: unknown): Columnar {
  return Object.fromEntries(
    Object.entries((values as Record<string, unknown> | undefined) ?? {})
      .filter(([, value]) => value !== undefined)
      .map(([col, value]) => [col, [value]])
  )
}

/** The values as the table stores them (cells.ts), or why Grist refuses them. */
function toStore(table: EmulatorTable, columns: Columnar): Columnar {
  ensureColumns(table, columns)
  return Object.fromEntries(
    Object.entries(columns).map(([colId, values]) => {
      const { type, isFormula, formula, formulaFn } = table.columns[colId]!
      if (formulaFn || (isFormula && formula !== "")) {
        throw new Error(`[Sandbox] ValueError Can't save value to formula column ${colId}`)
      }
      return [
        colId,
        values.map((value) => {
          try {
            return storeCell(value, type)
          } catch (err) {
            const message = (err as Error).message.replace(/(?= before it was added|$)/, ` in column ${table.tableId}.${colId}`)
            throw new Error(message, { cause: err })
          }
        }),
      ]
    })
  )
}

function bulkAddRecord(
  state: EmulatorDocumentState,
  [tableId, rowIds, columnar]: unknown[],
  changed: Set<string>
): number[] {
  const table = getTable(state, requireString(tableId, "BulkAddRecord.tableId"))
  const cols = toStore(table, (columnar as Columnar) ?? {})
  const ids = Array.isArray(rowIds) ? rowIds : []
  const length = ids.length || lengthOf(cols)
  const rows: GristReplicaRow[] = []
  for (let i = 0; i < length; i++) {
    const id = typeof ids[i] === "number" ? (ids[i] as number) : nextRowId(table)
    const row: GristReplicaRow = { id }
    for (const [colId, { type }] of Object.entries(table.columns)) row[colId] = cols[colId] ? cols[colId][i] : emptyCell(type)
    table.rows.push(row)
    rows.push(row)
  }
  evaluateFormulas(state, table, rows)
  changed.add(table.tableId)
  return rows.map((row) => row.id)
}

function bulkUpdateRecord(
  state: EmulatorDocumentState,
  [tableId, rowIds, columnar]: unknown[],
  changed: Set<string>
): null {
  const table = getTable(state, requireString(tableId, "BulkUpdateRecord.tableId"))
  const cols = toStore(table, (columnar as Columnar) ?? {})
  const rows = (rowIds as number[]).map((id) => {
    const row = findRow(table, id)
    if (!row) throw new Error(`[Sandbox] AssertionError docactions.[Bulk]UpdateRecord for non-existent record #${id}`)
    return row
  })
  rows.forEach((row, i) => {
    for (const colId of Object.keys(cols)) row[colId] = cols[colId]![i]
  })
  evaluateFormulas(state, table, rows)
  changed.add(table.tableId)
  return null
}

type Upserted = { recordIds: number[][]; addRecordIds: number[]; updateRecordIds: number[][] }

/** Updates the rows that hold the required values, or adds one that does (useractions.py, `BulkAddOrUpdateRecord`). */
function bulkAddOrUpdateRecord(
  state: EmulatorDocumentState,
  [tableId, required, columnar, options]: unknown[],
  changed: Set<string>
): Upserted {
  const table = getTable(state, requireString(tableId, "BulkAddOrUpdateRecord.tableId"))
  const require = (required as Columnar) ?? {}
  const values = (columnar as Columnar) ?? {}
  const { add = true, update = true, on_many = "first", allow_empty_require = false } = (options ?? {}) as Record<string, unknown>
  if (Object.keys(require).length === 0 && !allow_empty_require) {
    throw new Error("[Sandbox] ValueError require is empty but allow_empty_require isn't set")
  }
  if ("id" in require) throw notModelled("an upsert by row id")
  ensureColumns(table, { ...require, ...values })
  const key = (cells: unknown[]) => JSON.stringify(cells)
  const sought = Array.from({ length: lengthOf({ ...require, ...values }) }, (_, i) =>
    key(Object.entries(require).map(([col, cells]) => storeCell(cells[i], table.columns[col]!.type)))
  )
  if (Object.keys(require).length > 0 && new Set(sought).size < sought.length) throw new Error("[Sandbox] ValueError require values must be unique")
  const found = sought.map((cells) => table.rows.filter((row) => key(Object.keys(require).map((col) => row[col])) === cells).map((row) => row.id))

  const out: Upserted = { recordIds: [], addRecordIds: [], updateRecordIds: [] }
  found.forEach((matches, i) => {
    /** These columns' values for that row, for as many rows. */
    const at = (columns: Columnar, rows: unknown[]) => Object.fromEntries(Object.entries(columns).map(([col, cells]) => [col, rows.map(() => cells[i])]))
    let ids: number[] = []
    if (matches.length === 0 && add) {
      ids = bulkAddRecord(state, [tableId, [null], at({ ...require, ...values }, [null])], changed)
      out.addRecordIds.push(...ids)
    } else if (matches.length > 0 && update && (matches.length === 1 || on_many !== "none")) {
      ids = on_many === "all" ? matches : matches.slice(0, 1)
      bulkUpdateRecord(state, [tableId, ids, at(values, ids)], changed)
      out.updateRecordIds.push(ids)
    }
    out.recordIds.push(ids)
  })
  return out
}

function removeRecord(
  state: EmulatorDocumentState,
  [tableId, rowId]: unknown[],
  changed: Set<string>
): null {
  const table = getTable(state, requireString(tableId, "RemoveRecord.tableId"))
  const id = requireNumber(rowId, "RemoveRecord.rowId")
  const idx = findRowIndex(table, id)
  if (idx >= 0) table.rows.splice(idx, 1)
  if (state.selection.tableId === table.tableId && state.selection.rowId === id) {
    state.selection.rowId = table.rows[0]?.id ?? null
  }
  changed.add(table.tableId)
  return null
}

function bulkRemoveRecord(
  state: EmulatorDocumentState,
  [tableId, rowIds]: unknown[],
  changed: Set<string>
): null {
  const table = getTable(state, requireString(tableId, "BulkRemoveRecord.tableId"))
  const ids = new Set(rowIds as number[])
  table.rows = table.rows.filter((r) => !ids.has(r.id))
  if (state.selection.tableId === table.tableId && typeof state.selection.rowId === "number" && ids.has(state.selection.rowId)) {
    state.selection.rowId = table.rows[0]?.id ?? null
  }
  changed.add(table.tableId)
  return null
}

// ---------- column ops ----------

function addColumn(
  state: EmulatorDocumentState,
  [tableId, colId, info]: unknown[]
): null {
  const table = getTable(state, requireString(tableId, "AddColumn.tableId"))
  const col = requireString(colId, "AddColumn.colId")
  if (table.columns[col]) throw new Error(`Column ${col} already exists`)
  table.columns[col] = (info as EmulatorColumn) ?? {}
  for (const row of table.rows) {
    if (!(col in row)) row[col] = emptyCell(table.columns[col].type)
  }
  return null
}

function removeColumn(
  state: EmulatorDocumentState,
  [tableId, colId]: unknown[],
  changed: Set<string>
): null {
  const table = getTable(state, requireString(tableId, "RemoveColumn.tableId"))
  const col = requireString(colId, "RemoveColumn.colId")
  delete table.columns[col]
  for (const row of table.rows) delete row[col]
  changed.add(table.tableId)
  return null
}

function renameColumn(
  state: EmulatorDocumentState,
  [tableId, colId, newColId]: unknown[],
  changed: Set<string>
): null {
  const table = getTable(state, requireString(tableId, "RenameColumn.tableId"))
  const from = requireString(colId, "RenameColumn.colId")
  const to = requireString(newColId, "RenameColumn.newColId")
  if (!table.columns[from]) throw new Error(`Column ${from} not found`)
  if (from === to) return null
  table.columns[to] = table.columns[from]
  delete table.columns[from]
  for (const row of table.rows) {
    if (from in row) {
      row[to] = row[from]
      delete row[from]
    }
  }
  changed.add(table.tableId)
  return null
}

function modifyColumn(
  state: EmulatorDocumentState,
  [tableId, colId, info]: unknown[],
  changed: Set<string>
): null {
  const table = getTable(state, requireString(tableId, "ModifyColumn.tableId"))
  const col = requireString(colId, "ModifyColumn.colId")
  const column = table.columns[col]
  if (!column) throw new Error(`Column ${col} not found`)
  const modified = { ...column, ...(info as EmulatorColumn) }
  if ((modified.type ?? "Any") !== (column.type ?? "Any")) throw notModelled("a change of a column's type")
  table.columns[col] = modified
  changed.add(table.tableId)
  return null
}

// ---------- table ops ----------

function addTable(state: EmulatorDocumentState, [tableId, columns]: unknown[]): string {
  const id = requireString(tableId, "AddTable.tableId")
  if (state.tables.has(id)) throw new Error(`Table ${id} already exists`)
  const cols: Record<string, EmulatorColumn> = {}
  for (const c of (columns as Array<{ id: string } & EmulatorColumn>) ?? []) {
    cols[c.id] = { ...c }
  }
  state.tables.set(id, { tableId: id, columns: cols, rows: [] })
  return id
}

function removeTable(state: EmulatorDocumentState, [tableId]: unknown[]): null {
  const id = requireString(tableId, "RemoveTable.tableId")
  state.tables.delete(id)
  if (state.selection.tableId === id) {
    const fallback = state.tables.keys().next().value as string | undefined
    if (fallback) {
      state.selection.tableId = fallback
      state.selection.rowId = null
    }
  }
  return null
}

function renameTable(state: EmulatorDocumentState, [from, to]: unknown[]): null {
  const fromId = requireString(from, "RenameTable.from")
  const toId = requireString(to, "RenameTable.to")
  const table = state.tables.get(fromId)
  if (!table) throw new Error(`Table ${fromId} not found`)
  state.tables.delete(fromId)
  table.tableId = toId
  state.tables.set(toId, table)
  if (state.selection.tableId === fromId) state.selection.tableId = toId
  return null
}

// ---------- helpers ----------

function ensureColumns(table: EmulatorTable, columns: Columnar): void {
  // Grist refuses a write to a column the table doesn't have. A table with
  // no columns yet takes the columns of its first rows, as a test document can rely on.
  const known = Object.keys(table.columns).length > 0
  for (const col of Object.keys(columns)) {
    if (table.columns[col]) continue
    if (known) throw new Error(`[Sandbox] KeyError '${col}'`)
    table.columns[col] = inferType(columns[col]![0])
  }
}

function inferType(sample: unknown): EmulatorColumn {
  switch (typeof sample) {
    case "number":
      return { type: "Numeric" }
    case "boolean":
      return { type: "Bool" }
    case "string":
      return { type: "Text" }
    default:
      return { type: "Any" }
  }
}

function lengthOf(cols: Record<string, unknown[]>): number {
  for (const arr of Object.values(cols)) if (Array.isArray(arr)) return arr.length
  return 0
}

function requireString(value: unknown, name: string): string {
  if (typeof value !== "string" || !value) throw new Error(`Expected non-empty string for ${name}`)
  return value
}

function requireNumber(value: unknown, name: string): number {
  if (typeof value !== "number" || Number.isNaN(value)) throw new Error(`Expected number for ${name}`)
  return value
}
