/**
 * The widget's table as a builder reads it, column by column under their ids
 * in Grist: `row.Price`. For a widget that reads cells (`cells: true`).
 *
 * Nothing is decoded here: a value is the SDK's `gristCellValue`, a text its
 * `gristCellText`, and the cell behind them is `row.cells.Price`.
 */
import { useEffect, useMemo, useState } from "react"

import { gristCellText, gristCellValue, readGristCell, useGrist, type GristCell, type GristColumnInfo, type GristRow } from "grist-widget-sdk"

/** The table's columns, by id; none when the widget's access doesn't let it read them. */
type Columns = ReadonlyMap<string, GristColumnInfo>

const COLUMNS = Symbol("columns")

/**
 * A row: `row.Price` is a plain value, null for a cell that is empty, hidden,
 * in error or not of its column's type. A column that isn't there throws,
 * and says which are.
 */
export type GristTableRow = {
  readonly id: number
  /** The cells behind the values: which are hidden, or in error. */
  readonly cells: GristRow["cells"]
  readonly [COLUMNS]: Columns
  // oxlint-disable-next-line typescript/no-explicit-any -- what a column holds is known by its document only.
  readonly [column: string]: any
}

/** The cell of a column, or why there is none. */
export function cellOf(row: GristTableRow, column: string): GristCell {
  const cell = Object.hasOwn(row.cells, column) ? row.cells[column] : undefined
  if (cell) return cell
  const there = `It has: ${Object.keys(row.cells).join(", ")}.`
  throw new Error(row[COLUMNS].has(column) ? `The column "${column}" isn't shown in this widget: add it to the widget's columns in Grist. ${there}` : `There is no column "${column}" in this widget's table. ${there}`)
}

/** A column as Grist has it: its label, its type, its settings. */
export const columnOf = (row: GristTableRow, column: string): GristColumnInfo => row[COLUMNS].get(column) ?? { colId: column }

/** What a column is called in Grist. */
export function labelOf(row: GristTableRow, column: string): string {
  cellOf(row, column)
  return columnOf(row, column).label?.trim() || column
}

/** What JavaScript itself, or a library, asks of any object: never a column's name when no column has it. */
const ASKED = new Set(["then", "toJSON", "nodeType", "tagName", "asymmetricMatch", "hasAttribute"])

const handler: ProxyHandler<GristTableRow> = {
  get(row, name) {
    // A column of the document called "cells" is `row.cells.cells`.
    if (name === "id" || name === "cells") return row[name]
    if (typeof name === "string" && Object.hasOwn(row.cells, name)) return gristCellValue(row.cells[name]!, columnOf(row, name).type)
    if (typeof name === "symbol" || name in row || ASKED.has(name) || !/^[a-z]\w*$/i.test(name)) return Reflect.get(row, name)
    return cellOf(row, name)
  },
  has: (row, name) => name in row || (typeof name === "string" && Object.hasOwn(row.cells, name)),
  // `{ ...row, late: true }` keeps the columns.
  ownKeys: (row) => [...new Set([...Reflect.ownKeys(row), ...Object.keys(row.cells)])],
  getOwnPropertyDescriptor: (row, name) => (handler.has!(row, name) ? { configurable: true, enumerable: true, value: handler.get!(row, name, row) } : undefined),
}

/** The rows made of each row Grist sent: the same one while nothing in it changed. */
const made = new WeakMap<Columns, WeakMap<GristRow, GristTableRow>>()

function tableRow(row: GristRow, columns: Columns): GristTableRow {
  let rows = made.get(columns)
  if (!rows) made.set(columns, (rows = new WeakMap()))
  let own = rows.get(row)
  if (!own) {
    let cells: GristRow["cells"] | undefined
    const target = {
      id: row.id,
      // Read when something looks at the row: a table of 50,000 draws a hundred. Grist sent them without their
      // columns' types: "soon" is a text until the column says it takes dates.
      get cells() {
        return (cells ??= Object.fromEntries(Object.entries(row.cells).map(([column, cell]) => [column, readGristCell(cell, columns.get(column)?.type)])))
      },
      [COLUMNS]: columns,
    } as GristTableRow
    rows.set(row, (own = new Proxy(target, handler)))
  }
  return own
}

type ListColumns = (tableId: string) => Promise<GristColumnInfo[]>
/** Each table's columns as they were last read, for all the components of a page. */
const known = new WeakMap<ListColumns, Map<string, { columns: Columns; json: string }>>()

/** The table's columns: the same Map while nothing in them changed, so that its rows stay the same too. */
async function readColumns(listColumns: ListColumns, tableId: string): Promise<Columns> {
  // Below full access there are none: a value is read by its cell alone.
  const list = await listColumns(tableId).catch(() => null)
  let tables = known.get(listColumns)
  if (!tables) known.set(listColumns, (tables = new Map()))
  const was = tables.get(tableId)
  const json = list ? JSON.stringify(list) : (was?.json ?? "")
  if (was?.json === json) return was.columns
  const columns = new Map(list?.map((column) => [column.colId, column]))
  tables.set(tableId, { columns, json })
  return columns
}

/** What the table uses of `useGrist()`, whose rows are cells here. */
type Grist = { records: GristRow[] | null; currentTableId: string | null; listColumns: ListColumns }

const NO_ROWS: readonly GristTableRow[] = Object.freeze([])
const NO_COLUMNS: Columns = new Map()

/**
 * The rows the widget's section shows in Grist, in its order and with its
 * filters, and the table's columns. No row is given before the columns are
 * read: `loading` until then.
 */
export function useTable(): { rows: readonly GristTableRow[]; columns: Columns; loading: boolean } {
  const { records, currentTableId, listColumns } = useGrist() as unknown as Grist
  if (records?.[0] && !("cells" in records[0])) throw new Error("useTable() reads cells: declare the widget with `cells: true`.")
  const [, setRead] = useState<Columns | null>(null)
  useEffect(() => {
    if (!currentTableId || !records) return
    let live = true
    const read = () => void readColumns(listColumns, currentTableId).then((columns) => live && setRead(columns))
    read()
    // Grist sends the rows again when a column's type changes, and nothing for a choice added or a
    // format changed: they are read when the person comes back from the column's panel.
    const page = document.documentElement
    page.addEventListener("pointerenter", read)
    return () => {
      live = false
      page.removeEventListener("pointerenter", read)
    }
  }, [listColumns, currentTableId, records])
  const columns = (currentTableId && known.get(listColumns)?.get(currentTableId)?.columns) || null
  const rows = useMemo(() => (columns && records ? records.map((row) => tableRow(row, columns)) : null), [columns, records])
  return { rows: rows ?? NO_ROWS, columns: columns ?? NO_COLUMNS, loading: !rows }
}

/** A cell's text as Grist shows it: a reference's name, a price in its column's format. For a title, a search, a sort. */
export const shown = (row: GristTableRow, column: string): string => gristCellText(cellOf(row, column), columnOf(row, column))

/** Today, as a Date column's value: `"2026-01-31"`. */
export function today(): string {
  const now = new Date()
  return `${String(now.getFullYear()).padStart(4, "0")}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`
}

type List = readonly unknown[]
function listOf(value: unknown): List {
  if (Array.isArray(value)) return value
  throw new Error("add() and remove() change a list: a choice list, or a list of references.")
}

/** For `GristButton`'s `set`: the list with this item, its others kept. */
export const add =
  (item: string | number) =>
  (value: unknown): List => {
    const list = listOf(value)
    return list.includes(item) ? list : [...list, item]
  }

/** For `GristButton`'s `set`: the list without this item, its others kept. */
export const remove =
  (item: string | number) =>
  (value: unknown): List =>
    listOf(value).filter((other) => other !== item)
