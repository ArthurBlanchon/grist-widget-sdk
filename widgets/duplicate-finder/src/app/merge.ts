import { readGristCell, type GristCell, type GristColumnarTable, type GristColumnInfo, type GristUserActionTuple } from "grist-widget-sdk"
import { gristBulkRemoveRecordAction, gristBulkUpdateRecordAction } from "grist-widget-sdk/actions"

/** What a merge and the report read from Grist: a table as it stores it, whose cells a merge copies from one row to another. */
export type Reader = {
  listTables: () => Promise<string[]>
  listColumns: (tableId: string) => Promise<GristColumnInfo[]>
  fetchTable: (tableId: string) => Promise<GristColumnarTable>
}

export type Plan = {
  keep: number
  remove: number[]
  /** Blank cells of the kept row filled from the others. */
  filled: number
  /** References moved from a deleted row to the kept one, per table. */
  moved: { tableId: string; count: number }[]
  actions: GristUserActionTuple[]
  /** A table or a column is hidden whole from the person: Grist says neither its name nor whose it is. */
  partHidden: boolean
  /** What it was made from: another plan with the same one writes and deletes the same. */
  from: string
}

/**
 * A merge refused, as it would lose data, and where: the columns where the
 * access rules hide a cell or a formula left an error, or the rows that are gone.
 */
export type Refusal = { refused: "hidden" | "error" | "gone"; where: string[] }

const idsOf = (table: GristColumnarTable) => table.id as number[]
const labelOf = (column: GristColumnInfo) => column.label || column.colId

/**
 * One merge of `remove` into `keep`, as one list of actions (one undo in
 * Grist): the kept row's blank data cells filled from the others in
 * order, every Ref and RefList to a deleted row pointed at the kept one,
 * in every table, then the deleted rows removed.
 *
 * Refused when it could lose what a cell the access rules hide holds, which
 * Grist lets the person delete all the same: any cell of a deleted row; the
 * kept row's, when a deleted row has a value for it (it may be blank); a
 * reference to this table (it may be to a deleted row, and Grist empties
 * those). Refused too for an error in a deleted row's data cell, behind which
 * Grist keeps the value, and when a row is gone.
 */
export async function planMerge(api: Reader, tableId: string, keep: number, remove: number[]): Promise<Plan | Refusal> {
  const gone = new Set(remove)
  const hidden = new Set<string>()
  const errors = new Set<string>()
  const actions: GristUserActionTuple[] = []

  const own = await api.fetchTable(tableId)
  const at = new Map(idsOf(own).map((id, i) => [id, i]))
  const lost = [keep, ...remove].filter((id) => !at.has(id))
  if (lost.length) return { refused: "gone", where: lost.map(String) }

  // The kept row's blank cells, from the first deleted row that has something there.
  const columns = new Map((await api.listColumns(tableId)).map((c) => [c.colId, c]))
  const fill: Record<string, unknown> = {}
  const data: unknown[] = []
  // Every column Grist sent; a helper column is hidden with the one it serves.
  for (const [colId, values] of Object.entries(own)) {
    if (colId.startsWith("gristHelper_")) continue
    const column = columns.get(colId)
    const label = column ? labelOf(column) : colId
    const stored = [keep, ...remove].map((id) => values[at.get(id)!])
    const [kept, ...others] = stored.map((value) => readGristCell(value, column?.type).kind)
    if (others.includes("hidden")) hidden.add(label)
    if (column?.isFormula) continue
    data.push(colId, stored)
    if (others.some((kind) => kind === "error" || kind === "pending")) errors.add(label)
    const from = others.findIndex((kind) => kind !== "empty")
    if (!column || from < 0) continue
    if (kept === "hidden") hidden.add(label)
    else if (kept === "empty") fill[colId] = stored[from + 1]
  }
  const filled = Object.keys(fill).length
  if (filled) actions.push(gristBulkUpdateRecordAction(tableId, [keep], Object.fromEntries(Object.entries(fill).map(([c, v]) => [c, [v]]))))

  // References to a deleted row, in any table, moved to the kept row.
  const moved: Plan["moved"] = []
  for (const t of await api.listTables()) {
    const here = t === tableId
    const refs = (here ? [...columns.values()] : await api.listColumns(t)).filter((c) => !c.isFormula && (c.type === `Ref:${tableId}` || c.type === `RefList:${tableId}`))
    if (!refs.length) continue
    const table = here ? own : await api.fetchTable(t)
    let count = 0
    for (const column of refs) {
      const { colId } = column
      const rowIds: number[] = []
      const values: unknown[] = []
      idsOf(table).forEach((rowId, i) => {
        if (here && gone.has(rowId)) return
        const cell = readGristCell(here && rowId === keep && colId in fill ? fill[colId] : table[colId]?.[i], column.type)
        if (cell.kind === "hidden") hidden.add(here ? labelOf(column) : `${labelOf(column)} (${t})`)
        if (cell.kind !== "ref" && cell.kind !== "refs") return
        const before = [cell.value].flat()
        const n = before.filter((id) => gone.has(id)).length
        if (!n) return
        count += n
        rowIds.push(rowId)
        values.push(cell.kind === "ref" ? keep : ["L", ...new Set(before.map((id) => (gone.has(id) ? keep : id)))])
      })
      if (rowIds.length) actions.push(gristBulkUpdateRecordAction(t, rowIds, { [colId]: values }))
    }
    if (count) moved.push({ tableId: t, count })
  }

  if (hidden.size) return { refused: "hidden", where: [...hidden] }
  if (errors.size) return { refused: "error", where: [...errors] }
  actions.push(gristBulkRemoveRecordAction(tableId, remove))
  const partHidden = (await api.fetchTable("_grist_Tables_column")).colId!.includes("")
  return { keep, remove, filled, moved, actions, partHidden, from: JSON.stringify([data, actions]) }
}

export type ColumnReport = { colId: string; label: string; type: string; blank: number; wrongType: number; errors: number; broken: number | null }

/**
 * Each column's blank cells, cells that don't fit its type, formula errors,
 * and, for a Ref or RefList column, references to rows that Grist doesn't give:
 * they don't exist, or the access rules hide them. A cell they hide is none of them.
 */
export async function columnReport(api: Reader, tableId: string): Promise<ColumnReport[]> {
  const [columns, table] = await Promise.all([api.listColumns(tableId), api.fetchTable(tableId)])
  const targetOf = (type = "") => /^Ref(?:List)?:(.+)$/.exec(type)?.[1]
  const targets = new Set(columns.map((c) => targetOf(c.type)).filter((t) => t !== undefined))
  const rowIds = new Map(await Promise.all([...targets].map(async (t) => [t, await api.fetchTable(t).then((rows) => new Set(idsOf(rows)), () => null)] as const)))
  return columns.map((column) => {
    const { colId, type = "Any" } = column
    const exists = rowIds.get(targetOf(type) ?? "")
    const cells = (table[colId] ?? []).map((value) => readGristCell(value, type))
    const count = (kind: GristCell["kind"]) => cells.filter((cell) => cell.kind === kind).length
    const refs = cells.flatMap((cell) => (cell.kind === "ref" || cell.kind === "refs" ? cell.value : []))
    return {
      colId,
      label: labelOf(column),
      type,
      blank: count("empty"),
      wrongType: count("misfit"),
      errors: count("error"),
      broken: exists ? refs.filter((id) => !exists.has(id)).length : null,
    }
  })
}
