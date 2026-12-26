/**
 * A section's rows as cells: `{ id, cells }`, and the mapped record beside
 * them, plain values with their cells one step away.
 *
 * Grist sends every row again after each change. A row, a mapped row and a
 * cell stay the same objects while nothing in them changed, so a component
 * that takes one as a prop can skip its render; and a cell is read when
 * something looks at it, since a table of 50,000 rows draws thirty.
 */

import type { ReplicaTableColumnMetaLite } from "../helpers/build-replica-document"
import { keyed, mapKeys, readGristCell, type GristCell } from "../helpers/grist-cell"
import type { GristColumnsToMap, GristFetchSelectedOptions, GristWidgetColumnMap } from "../types"
import { checkSchema, nameOf, typeOf, type GristCellIssue, type StandardSchema } from "./cells"

/** A row: its id, and its cells under their real column ids. */
export type GristRow = { id: number; cells: Record<string, GristCell> }

type Raw = Record<string, unknown>
/** A table as a list per column, `{ id: [...], Name: [...] }`: what `fetchRows(tableId, { columnar: true })` gives. */
export type GristColumnarTable = Record<string, unknown[]>

/** @internal Rows as Grist sent them, a list per column; `shown`: the same rows, references as what their columns show. */
export type SentRows = { cells: GristColumnarTable; shown?: GristColumnarTable }

/**
 * @internal Each cell with its kind, and a reference as its row's id. A Grist
 * before 1.7.12 has no `cellFormat`, and would send what a reference shows:
 * `expandRefs` says it for both.
 */
export const CELLS: GristFetchSelectedOptions = { format: "columns", keepEncoded: true, cellFormat: "typed", expandRefs: false }

/** @internal A reference as what its column shows: a second read, there is no way to have both in one. */
export const SHOWN: GristFetchSelectedOptions = { format: "columns", keepEncoded: true, cellFormat: "normal", expandRefs: true }

/** @internal Whether two values are the same, lists and dicts by their items. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false
  if (a instanceof Date || b instanceof Date) return a instanceof Date && b instanceof Date && a.getTime() === b.getTime()
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((item, i) => same(item, b[i]))
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every((key) => same((a as Raw)[key], (b as Raw)[key]))
}

/** The array as it was, when it still holds the same objects. */
const keep = <T extends unknown[] | null>(before: T | undefined, now: T): T => (before && now && before.length === now.length && now.every((item, i) => item === before[i]) ? before : now)

/** @internal One row, as a list per column. */
export const oneRow = (row: Raw): GristColumnarTable => mapKeys(row, (cell) => [cell])

/** @internal The columns of `of`, their rows in the order of `ids`: two reads may not find the same rows. */
export function inOrder(of: GristColumnarTable, ids: unknown[]): GristColumnarTable {
  if (same(of.id, ids)) return of
  const at = new Map(of.id!.map((id, i) => [id, i]))
  return mapKeys(of, (column) => ids.map((id) => column[at.get(id)!]))
}

/** A table's row ids in Grist's order: as people moved the rows, then by id. */
function gristOrder({ id, manualSort = [] }: GristColumnarTable): number[] {
  const ids = id as number[]
  const place = new Map(ids.map((row, i) => [row, (manualSort[i] as number | undefined) ?? Infinity]))
  return [...ids].sort((a, b) => place.get(a)! - place.get(b)! || a - b)
}

/** Asks for what references show. `ref`, `refs`: what stands in for a reference's `shown` until then, by the cell's kind, and asks at the first look. */
type Asking = { ask: () => void; ref: object; refs: object }

/** A reference with what its column shows for it. `shown` is as Grist sends it, undefined when it wasn't read. */
function withShown(cell: GristCell, shown: unknown, asking?: Asking): GristCell {
  if ((cell.kind !== "ref" && cell.kind !== "refs") || cell.table === "_grist_Attachments") return cell
  if (shown === undefined) return asking ? Object.assign(Object.create(asking[cell.kind]) as GristCell, cell) : cell
  // A Grist before 1.7.12 tags a number that a reference shows as if it were a row's id.
  const value = Array.isArray(shown) && shown[0] === "R" && shown[1] === cell.table ? shown[2] : shown
  if (cell.kind === "ref") return { ...cell, shown: readGristCell(value) }
  // An error, or a hidden cell, is one for the whole list.
  return { ...cell, shown: value === null ? [] : (Array.isArray(value) && value[0] === "L" ? value.slice(1) : [value]).map((item) => readGristCell(item)) }
}

/**
 * A cell of the section, where Grist sends a date and a reference with their
 * kind, whatever its version: a bare number is a number, which a widget's
 * declared type can't make a day. A formula's reference shows nothing but itself.
 */
function sectionCell(raw: unknown, type: string | undefined, shown: unknown, asking?: Asking): GristCell {
  const cell = readGristCell(raw, type)
  if (typeof raw === "number" && cell.kind !== "number" && cell.kind !== "bool") return { kind: "misfit", text: String(raw) }
  if (shown !== undefined && same(raw, shown)) return cell
  // A Grist before 1.7.12 sends a list of references as one of numbers, where the
  // widget declares no type: only what it shows says which one it is.
  if (cell.kind === "list" && cell.value.every((item) => item.kind === "number")) {
    if (shown === undefined) asking?.ask()
    else return withShown({ kind: "refs", value: gristCellValue(cell) as number[], table: "" }, shown)
  }
  return withShown(cell, shown, asking)
}

type ReadCell = (column: string, raw: unknown, shown: unknown) => GristCell

/** The row `at` a place of what Grist sent, each cell read at the first look. */
class LazyRow {
  /** Those read so far. */
  cells = keyed<GristCell>()
  mapped?: { value: Raw; issues: readonly GristCellIssue[] }
  readonly id: number
  readonly row: GristRow
  private whole = false

  constructor(
    public from: SentRows,
    public at: number,
    private readonly read: ReadCell
  ) {
    this.id = from.cells.id![at] as number
    const all = () => this.all()
    this.row = {
      id: this.id,
      get cells() {
        return all()
      },
    }
  }

  cell(column: string): GristCell {
    return (this.cells[column] ??= this.peek(column))
  }

  /** The cell, not kept: a widget that declares twenty columns looks at the cells behind few of their values. */
  peek(column: string): GristCell {
    return this.cells[column] ?? this.read(column, ...this.sent(column))
  }

  /** The cell as Grist sent it, and what it shows. */
  sent(column: string): [raw: unknown, shown: unknown] {
    return [this.from.cells[column]?.[this.at], this.from.shown?.[column]?.[this.at]]
  }

  private all(): GristRow["cells"] {
    if (!this.whole) {
      const { id: _id, ...columns } = this.from.cells
      this.cells = mapKeys(columns, (_column, name) => this.cell(name))
      this.whole = true
    }
    return this.cells
  }

  /** Whether Grist sends the same cell again. */
  has(column: string, from: SentRows, at: number): boolean {
    return same(this.from.cells[column]?.[this.at], from.cells[column]?.[at]) && same(this.from.shown?.[column]?.[this.at], from.shown?.[column]?.[at])
  }
}

/** The declared type of each mapped column, by its real id: under two names, the first that says one. */
function declaredTypes(columns: GristColumnsToMap, mappings: GristWidgetColumnMap | null): Map<string, string | undefined> {
  const types = new Map<string, string | undefined>()
  for (const column of columns) for (const id of [mappings?.[nameOf(column)] ?? []].flat()) types.set(id, types.get(id) ?? typeOf(column))
  return types
}

const rowsOf = (from: SentRows, read: ReadCell): LazyRow[] => from.cells.id!.map((_id, at) => new LazyRow(from, at, read))

/** @internal The section's rows, read once (`fetchRows()`). */
export function sectionRows(from: SentRows, columns: GristColumnsToMap = [], mappings: GristWidgetColumnMap | null): GristRow[] {
  const types = declaredTypes(columns, mappings)
  return rowsOf(from, (column, raw, shown) => sectionCell(raw, types.get(column), shown)).map(({ row }) => row)
}

/** @internal A table's rows as Grist stores them (`fetchRows(tableId)`), in its order: its columns' types say what each cell is. */
export function tableRows(stored: GristColumnarTable, columns: ReadonlyMap<string, ReplicaTableColumnMetaLite>): GristRow[] {
  const table = inOrder(stored, gristOrder(stored))
  const names = Object.keys(table).filter((name) => name !== "manualSort" && !name.startsWith("gristHelper_"))
  // Grist keeps what a reference shows in a column of its own, which comes with the rows.
  const helpers = new Map([...columns].map(([name, column]) => [column.colRef, name]))
  const shownIn = (name: string) => helpers.get(columns.get(name)?.displayColRef) ?? name
  const from: SentRows = {
    cells: Object.fromEntries(names.map((name) => [name, table[name]!])),
    shown: Object.fromEntries(names.flatMap((name) => (shownIn(name) === name ? [] : [[name, table[shownIn(name)] ?? []]]))),
  }
  return rowsOf(from, (column, raw, shown) => withShown(readGristCell(raw, columns.get(column)?.type), shown)).map(({ row }) => row)
}

/** @internal `mappedRecord.id` and `.cells` are the row's: no column can be declared under these names. */
export function checkColumnNames({ columns }: { columns?: GristColumnsToMap }): void {
  const name = columns?.map(nameOf).find((name) => name === "id" || name === "cells")
  if (name) throw new Error(`grist-widget-sdk: a column can't be declared as "${name}", which mappedRecord keeps for the row's own. Give it another name; its title is what Grist shows.`)
}

/**
 * A cell's plain value, as `mappedRecord` gives it: a text, a number, a day
 * (`"2026-01-05"`), a `Date`, a list, a reference's row id. An empty cell is
 * its column's empty value (`""`, `false`, `[]`), or null. So is a cell that
 * holds no value: hidden, in error, or not of its column's type. The cell
 * itself says which.
 */
export function gristCellValue(cell: GristCell, type?: string): unknown {
  switch (cell.kind) {
    case "list":
      return cell.value.map((item) => gristCellValue(item))
    case "dict":
      return mapKeys(cell.value, (item) => gristCellValue(item))
    case "empty":
      return type === "Text" ? "" : type === "Bool" ? false : type && /^(ChoiceList|RefList|Attachments)/.test(type) ? [] : null
  }
  return "value" in cell ? cell.value : null
}

/** Why a declared cell has no value, when it is the document's to fix: a hidden cell isn't, nor one in a column that takes anything. */
function issueOf(cell: GristCell, type: string | undefined): string | null {
  if (cell.kind === "error") return `formula error (${cell.name})`
  if (cell.kind !== "misfit" || !type || /(^|,)\s*Any\s*(,|$)/.test(type)) return null
  return `"${cell.text}" doesn't fit a ${type.split(":")[0]} column`
}

const NO_ISSUES: readonly GristCellIssue[] = []

/** What `useGrist()` shows of the rows Grist sent. */
export type RowsRead = {
  record: GristRow | null
  records: GristRow[] | null
  mappedRecord: Raw | null
  mappedRecords: Raw[] | null
  issues: readonly GristCellIssue[]
}

type Rows = { record: SentRows | null; records: SentRows | null; mappings: GristWidgetColumnMap | null }

/**
 * @internal Reads the rows of one connection. `ask` is called when a component
 * first looks at what a reference shows: a widget that never does pays no
 * second read.
 */
export function createRowReader(declared: GristColumnsToMap = [], schema: StandardSchema | undefined, ask: () => void): (rows: Rows) => RowsRead {
  const PENDING: GristCell = { kind: "pending" }
  const asking: Asking = {
    ask,
    ref: {
      get shown() {
        ask()
        return PENDING
      },
    },
    refs: {
      get shown() {
        ask()
        return [PENDING]
      },
    },
  }
  const typeUnder = new Map(declared.map((column) => [nameOf(column), typeOf(column)]))
  let mappings: GristWidgetColumnMap | null = null
  let types = declaredTypes(declared, mappings)
  /** The declared names that are mapped, with their real column ids. */
  let mapped = keyed<string | string[]>()
  /** The rows by id, all of what Grist sent last; and the selected one, which it sends apart: for a while one is ahead of the other. */
  let known = new Map<number, LazyRow>()
  let sent: SentRows | null = null
  let selected: LazyRow | null = null
  let last: { rows: Rows; out: RowsRead } | null = null

  const read: ReadCell = (column, raw, shown) => sectionCell(raw, types.get(column), shown, asking)

  /** The row `at` a place, with the cells of `before` that hold the same. */
  function changed(from: SentRows, at: number, before: LazyRow | null | undefined): LazyRow {
    const row = new LazyRow(from, at, read)
    for (const column in before?.cells) if (before!.has(column, from, at)) row.cells[column] = before!.cells[column]!
    return row
  }
  const sameRow = (row: LazyRow, from: SentRows, at: number) => Object.keys({ ...row.from.cells, ...from.cells }).every((column) => row.has(column, from, at))

  function readAll(from: SentRows): LazyRow[] {
    const before = from.cells.id!.map((id) => known.get(id as number))
    // Column by column: a million cells to compare, in a few milliseconds.
    const differs = before.map((row) => !row)
    for (const part of ["cells", "shown"] as const) {
      for (const column of Object.keys({ ...sent?.[part], ...from[part] })) {
        const [was, is] = [sent?.[part]?.[column], from[part]?.[column]]
        for (let i = 0; i < before.length; i++) {
          if (differs[i]) continue
          const [a, b] = [was?.[before[i]!.at], is?.[i]]
          if (a !== b && !same(a, b)) differs[i] = true
        }
      }
    }
    return before.map((row, at) => {
      if (differs[at]) {
        const ahead = selected && selected.id === from.cells.id![at] && sameRow(selected, from, at) ? selected : null
        if (!ahead) return changed(from, at, row)
        row = ahead
      }
      // What it was read from can go.
      row!.from = from
      row!.at = at
      return row!
    })
  }

  /** The mapped record, with the cells behind its values, read when a component looks at them. */
  function mapRow(from: LazyRow): NonNullable<LazyRow["mapped"]> {
    if (declared.length === 0) return { value: from.row, issues: NO_ISSUES }
    /** The cell as `name` declares it: the row's own, unless the column is also under another name, of another type. */
    const cellUnder = (name: string, id: string) => (typeUnder.get(name) === types.get(id) ? from.cell(id) : sectionCell(from.sent(id)[0], typeUnder.get(name), from.sent(id)[1], asking))
    let cells: Raw | undefined
    const behind = () => (cells ??= mapKeys(mapped, (real, name) => (typeof real === "string" ? cellUnder(name, real) : real.map((id) => cellUnder(name, id)))))
    const record = (): Raw => ({
      id: from.id,
      get cells() {
        return behind()
      },
    })
    const values: Raw = schema ? { id: from.id } : record()
    const issues: GristCellIssue[] = []
    for (const name in mapped) {
      const take = (id: string) => {
        const type = typeUnder.get(name)
        const cell = type === types.get(id) ? from.peek(id) : cellUnder(name, id)
        const message = issueOf(cell, type)
        if (message) issues.push({ rowId: from.id, column: name, message, value: cellUnder(name, id) })
        return gristCellValue(cell, type)
      }
      const real = mapped[name]!
      values[name] = typeof real === "string" ? take(real) : real.map(take)
    }
    return { value: schema ? Object.assign(record(), checkSchema(schema, values, issues)) : values, issues: issues.length ? issues : NO_ISSUES }
  }

  return (rows) => {
    if (last && last.rows.record === rows.record && last.rows.records === rows.records && last.rows.mappings === rows.mappings) return last.out
    if (!same(mappings, rows.mappings)) {
      mappings = rows.mappings
      types = declaredTypes(declared, mappings)
      mapped = keyed()
      for (const name of declared.map(nameOf)) if (mappings?.[name]?.length) mapped[name] = mappings[name]
      known = new Map()
      selected = null
    }
    const records = rows.records && readAll(rows.records)
    known = new Map(records?.map((row) => [row.id, row]))
    sent = rows.records
    if (rows.record) {
      const before = known.get(rows.record.cells.id![0] as number) ?? selected
      selected = before && sameRow(before, rows.record, 0) ? before : changed(rows.record, 0, before)
    } else selected = null

    // Like Grist's own mapColumnNames: nothing before every required column is mapped.
    const complete = declared.every((column) => mappings?.[nameOf(column)]?.length || (typeof column === "object" && column.optional && mappings))
    const map = (row: LazyRow) => (row.mapped ??= mapRow(row))
    const mappedRecord = complete && selected ? map(selected) : null
    const mappedRecords = complete && records ? records.map(map) : null
    const read = [...(mappedRecords ?? []), ...(mappedRecord && !records?.includes(selected!) ? [mappedRecord] : [])]
    last = {
      rows,
      out: {
        record: selected && selected.row,
        // New each time Grist sends the rows: for a column that isn't mapped, nothing else tells of a change.
        records: keep(last?.rows.records === rows.records ? last.out.records : undefined, records && records.map((row) => row.row)),
        mappedRecord: mappedRecord && mappedRecord.value,
        mappedRecords: keep(last?.out.mappedRecords, mappedRecords && mappedRecords.map((row) => row.value)),
        issues: keep(last?.out.issues as GristCellIssue[] | undefined, read.flatMap((row) => row.issues)),
      },
    }
    return last.out
  }
}
