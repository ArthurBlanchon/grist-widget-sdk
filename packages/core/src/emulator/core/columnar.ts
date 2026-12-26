/**
 * An {@link EmulatorTable}'s rows as Grist sends them, a list per column:
 * `{ id: number[], colA: unknown[], … }`. cells.ts says what each cell is.
 */

import type { GristReplicaRow } from "../../sdk/types"
import { decodeCell, emptyCell, splitType, tagCell } from "./cells"
import type { EmulatorDocumentState, EmulatorTable } from "./types"

export type ColumnarTable = Record<string, unknown[]>

/** What a widget asks of a read of its section: Grist's own options. */
export type ReadOptions = {
  /** Off (Grist's default here): the values the plugin API decodes. On: the cells as Grist sends them. */
  keepEncoded?: boolean
  /** On (Grist's default, unless `cellFormat` is "typed"): a reference as its column shows it. Off: as the row it points at. */
  expandRefs?: boolean
  /** "typed": each cell tagged with its kind. "normal": no tag added. Without it: a date and a reference tagged. */
  cellFormat?: string
  /** Other than "shown", it takes full access. No section here leaves a column out. */
  includeColumns?: "shown" | "normal" | "all"
}

/** The rows as `docApi.fetchTable` gives them: every cell as Grist stores it. */
export function rowsToColumnar(table: EmulatorTable, rows: readonly GristReplicaRow[]): ColumnarTable {
  const out: ColumnarTable = { id: rows.map((row) => row.id) }
  for (const col of Object.keys(table.columns)) out[col] = rows.map((row) => row[col])
  return out
}

/** By column, how to read a row's cell as the widget's section gives it. */
export function sectionReaders(state: EmulatorDocumentState, table: EmulatorTable, options: ReadOptions = {}): [string, (row: GristReplicaRow) => unknown][] {
  const typed = options.cellFormat === "typed"
  const expandRefs = options.expandRefs ?? !typed
  return Object.entries(table.columns).map(([colId, { type }]) => {
    const cell = (expandRefs && shownCells(state, table, colId)) || ((row: GristReplicaRow) => row[colId])
    const send = options.cellFormat === "normal" ? cell : (row: GristReplicaRow) => tagCell(cell(row), type, typed)
    return [colId, options.keepEncoded ? send : (row) => decodeCell(send(row))]
  })
}

/** What a reference column shows, looked up now: its visible column's cells or, without one, those of the helper column it names. */
function shownCells(state: EmulatorDocumentState, table: EmulatorTable, colId: string): ((row: GristReplicaRow) => unknown) | undefined {
  const { type, colRef, visibleColRef, displayColRef } = table.columns[colId]!
  const [base, target] = splitType(type)
  if (base !== "Ref" && base !== "RefList") return undefined
  const byRef = (of: EmulatorTable | undefined, ref: number | undefined) =>
    ref === undefined ? undefined : Object.keys(of?.columns ?? {}).find((id) => of!.columns[id]!.colRef === ref)
  const visible = byRef(state.tables.get(target), visibleColRef)
  if (visible) return followReference(state, table, colId, visible)
  const helper = displayColRef === colRef ? undefined : byRef(table, displayColRef)
  if (helper) return (row) => row[helper]
  return visibleColRef ? () => NOT_IN_THE_DOCUMENT : undefined
}

/** What a reference shows when the document lacks it (Grist's access rules hide it, say): an error cell that says so. */
const NOT_IN_THE_DOCUMENT = ["E", "NotModelled", "the emulator's document doesn't hold what this reference shows"]

/**
 * What the formula `$<colId>.<shownId>` gives, which is how Grist makes the
 * column a reference shows. A row that doesn't exist gives an empty cell.
 */
export function followReference(state: EmulatorDocumentState, table: EmulatorTable, colId: string, shownId: string): ((row: GristReplicaRow) => unknown) | undefined {
  const { type, isFormula } = table.columns[colId]!
  const [base, target] = splitType(type)
  const pointed = state.tables.get(target)
  const shown = pointed?.columns[shownId]
  if (!pointed || !shown || (base !== "Ref" && base !== "RefList")) return undefined
  // Reading an error raises it again: one a document was opened with has lost its name.
  const raised = (error: unknown[], live: boolean | undefined) => ["E", live ? error[1] : "NoneType"]
  const isError = (cell: unknown): cell is unknown[] => Array.isArray(cell) && cell[0] === "E"
  const byId = new Map(pointed.rows.map((row) => [row.id, row]))
  const one = (id: unknown) => {
    const cell = byId.has(id as number) ? byId.get(id as number)![shownId] : emptyCell(shown.type)
    // Grist shows the name its access rules hide.
    if (Array.isArray(cell) && cell[0] === "C") return NOT_IN_THE_DOCUMENT
    return isError(cell) ? raised(cell, shown.isFormula) : tagCell(cell, shown.type, true)
  }
  return (row) => {
    const cell = row[colId]
    if (typeof cell === "string") return ["E", "InvalidTypedValue", base, cell]
    if (isError(cell)) return raised(cell, isFormula)
    if (Array.isArray(cell) && cell[0] !== "L") return cell
    if (base === "Ref") return one(cell)
    const items = ((cell ?? ["L"]) as unknown[]).slice(1).map(one)
    return items.find(isError) ?? ["L", ...items]
  }
}
