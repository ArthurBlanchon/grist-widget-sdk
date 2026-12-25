import type { GristColumnInfo, GristUserActionTuple } from "grist-widget-sdk"
import { gristBulkRemoveRecordAction, gristBulkUpdateRecordAction } from "grist-widget-sdk/actions"

import { isHidden } from "@shared/grist/fields"

import { isBlank } from "./match"

/** What a merge and the report read from Grist. */
export type Reader = {
  listTables: () => Promise<string[]>
  listColumns: (tableId: string) => Promise<GristColumnInfo[]>
  fetchRows: (tableId: string) => Promise<Record<string, unknown>[]>
}

export type Plan = {
  keep: number
  remove: number[]
  /** Blank cells of the kept row filled from the others. */
  filled: number
  /** References moved from a deleted row to the kept one, per table. */
  moved: { tableId: string; count: number }[]
  actions: GristUserActionTuple[]
  /** What it was made from: another plan with the same one writes and deletes the same. */
  from: string
}

/**
 * A merge refused, as it would lose data, and where: the columns where the
 * access rules hide a cell or a formula left an error, or the rows that are gone.
 */
export type Refusal = { refused: "hidden" | "error" | "gone"; where: string[] }

const ids = (v: unknown): number[] => (Array.isArray(v) ? v.filter((x): x is number => typeof x === "number") : [])
/** A cell Grist couldn't compute: `["E", ...]`. */
export const isError = (v: unknown) => Array.isArray(v) && v[0] === "E"

/**
 * One merge of `remove` into `keep`, as one list of actions (one undo in
 * Grist): the kept row's blank data cells filled from the others in
 * order, every Ref and RefList to a deleted row pointed at the kept one,
 * in every table, then the deleted rows removed.
 *
 * Refused when it could lose what a cell the access rules hide holds, which
 * Grist sends as a marker, never a value, and lets the person delete: any
 * cell of a deleted row; the kept row's, when a deleted row has a value for
 * it (it may be blank); a reference to this table (it may be to a deleted
 * row, and Grist empties those). Refused too for an error in a deleted row's
 * data cell, behind which Grist keeps the value, and when a row is gone.
 */
export async function planMerge(api: Reader, tableId: string, keep: number, remove: number[]): Promise<Plan | Refusal> {
  const gone = new Set(remove)
  const hidden = new Set<string>()
  const errors = new Set<string>()
  const actions: GristUserActionTuple[] = []
  const tables = await api.listTables()
  const cache = new Map<string, Record<string, unknown>[]>()
  const rowsOf = async (t: string) => cache.get(t) ?? (cache.set(t, await api.fetchRows(t)), cache.get(t)!)

  // The kept row's blank cells, from the first deleted row that has one.
  const own = await rowsOf(tableId)
  const byId = new Map(own.map((r) => [r.id as number, r]))
  const kept = byId.get(keep)
  const lost = [keep, ...remove].filter((id) => !byId.has(id))
  if (!kept || lost.length) return { refused: "gone", where: lost.map(String) }
  const fill: Record<string, unknown> = {}
  const columns = await api.listColumns(tableId)
  const label = (colId: string) => columns.find((c) => c.colId === colId)?.label || colId
  const computed = new Set(columns.filter((c) => c.isFormula).map((c) => c.colId))
  // Every column Grist sent, those listColumns() leaves out (a "created by") too; a helper column is hidden with the one it serves.
  const cellsOf = (id: number) => Object.entries(byId.get(id)!).filter(([colId]) => !colId.startsWith("gristHelper_"))
  for (const id of remove) {
    for (const [colId, v] of cellsOf(id)) {
      if (isHidden(v, true)) hidden.add(label(colId))
      else if (isError(v) && !computed.has(colId)) errors.add(label(colId))
    }
  }
  const data = [keep, ...remove].map((id) => cellsOf(id).filter(([colId]) => !computed.has(colId)))
  for (const col of columns) {
    if (col.isFormula) continue
    const unknown = isHidden(kept[col.colId], true)
    if (!unknown && !isBlank(kept[col.colId], col.type)) continue
    const from = remove.map((id) => byId.get(id)![col.colId]).find((v) => !isBlank(v, col.type))
    if (from === undefined) continue
    if (unknown) hidden.add(label(col.colId))
    else fill[col.colId] = from
  }
  if (Object.keys(fill).length) {
    Object.assign(kept, fill)
    actions.push(gristBulkUpdateRecordAction(tableId, [keep], Object.fromEntries(Object.entries(fill).map(([c, v]) => [c, [v]]))))
  }

  // References to a deleted row, in any table, moved to the kept row.
  const moved: Plan["moved"] = []
  for (const t of tables) {
    const refCols = (await api.listColumns(t)).filter((c) => !c.isFormula && (c.type === `Ref:${tableId}` || c.type === `RefList:${tableId}`))
    if (!refCols.length) continue
    let count = 0
    for (const col of refCols) {
      const list = col.type!.startsWith("RefList:")
      const rowIds: number[] = []
      const values: unknown[] = []
      for (const row of await rowsOf(t)) {
        if (t === tableId && gone.has(row.id as number)) continue
        const v = row[col.colId]
        if (isHidden(v, true)) hidden.add(t === tableId ? label(col.colId) : `${col.label || col.colId} (${t})`)
        else if (list) {
          const before = ids(v)
          if (!before.some((id) => gone.has(id))) continue
          const after = [...new Set(before.map((id) => (gone.has(id) ? keep : id)))]
          rowIds.push(row.id as number)
          values.push(["L", ...after])
          count += before.filter((id) => gone.has(id)).length
        } else if (typeof v === "number" && gone.has(v)) {
          rowIds.push(row.id as number)
          values.push(keep)
          count++
        }
      }
      if (rowIds.length) actions.push(gristBulkUpdateRecordAction(t, rowIds, { [col.colId]: values }))
    }
    if (count) moved.push({ tableId: t, count })
  }

  if (hidden.size) return { refused: "hidden", where: [...hidden] }
  if (errors.size) return { refused: "error", where: [...errors] }
  actions.push(gristBulkRemoveRecordAction(tableId, remove))
  return { keep, remove, filled: Object.keys(fill).length, moved, actions, from: JSON.stringify([data, actions]) }
}

export type ColumnReport = { colId: string; label: string; type: string; blank: number; wrongType: number; errors: number; broken: number | null }

/** Whether a stored value fits its column's type (Any and Text-like take anything). */
function fits(type: string, v: unknown): boolean {
  const base = type.split(":")[0]
  switch (base) {
    case "Numeric":
    case "Int":
    case "Date":
    case "DateTime":
    case "Ref":
    case "ManualSortPos":
      return typeof v === "number"
    case "Bool":
      return typeof v === "boolean"
    case "ChoiceList":
    case "RefList":
    case "Attachments":
      return Array.isArray(v)
    case "Choice":
    case "Text":
      return typeof v === "string"
    default:
      return true
  }
}

/**
 * Each column's blank cells, cells that don't fit its type, formula errors,
 * and, for a Ref or RefList column, references to rows that don't exist.
 */
export async function columnReport(api: Reader, tableId: string): Promise<ColumnReport[]> {
  const [columns, rows] = await Promise.all([api.listColumns(tableId), api.fetchRows(tableId)])
  const refIds = new Map<string, Set<number>>()
  for (const col of columns) {
    const m = /^Ref(?:List)?:(.+)$/.exec(col.type ?? "")
    if (m && !refIds.has(m[1]!)) refIds.set(m[1]!, new Set((await api.fetchRows(m[1]!)).map((r) => r.id as number)))
  }
  return columns.map((col) => {
    const type = col.type ?? "Any"
    const target = /^Ref(?:List)?:(.+)$/.exec(type)?.[1]
    const exists = target ? refIds.get(target) : undefined
    let blank = 0
    let wrongType = 0
    let errors = 0
    let broken = 0
    for (const row of rows) {
      const v = row[col.colId]
      if (isError(v)) errors++
      else if (isBlank(v, type)) blank++
      else if (!fits(type, v)) wrongType++
      else if (exists) broken += (typeof v === "number" ? [v] : ids(v)).filter((id) => id > 0 && !exists.has(id)).length
    }
    return { colId: col.colId, label: col.label || col.colId, type, blank, wrongType, errors, broken: exists ? broken : null }
  })
}
