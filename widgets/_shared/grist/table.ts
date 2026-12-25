/**
 * A table as a builder reads it, the widget's own or another one, column by column under their ids
 * in Grist: `row.Price`. For a widget that reads cells (`cells: true`).
 *
 * Nothing is decoded here: a value is the SDK's `gristCellValue`, a text its
 * `gristCellText`, and the cell behind them is `row.cells.Price`.
 */
import { useEffect, useMemo, useSyncExternalStore } from "react"

import { gristCellText, gristCellValue, readGristCell, useGrist, type GristCell, type GristColumnInfo, type GristRow } from "grist-widget-sdk"

/** The table's columns, by id; none when the widget's access doesn't let it read them. */
type Columns = ReadonlyMap<string, GristColumnInfo>

const COLUMNS = Symbol("columns")
/** The table a row is of, when it isn't the widget's own. */
export const TABLE = Symbol("table")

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
  readonly [TABLE]?: string
  // oxlint-disable-next-line typescript/no-explicit-any -- what a column holds is known by its document only.
  readonly [column: string]: any
}

/** The cell of a column, or why there is none. */
export function cellOf(row: GristTableRow, column: string): GristCell {
  const cell = Object.hasOwn(row.cells, column) ? row.cells[column] : undefined
  if (cell) return cell
  const there = `It has: ${Object.keys(row.cells).join(", ")}.`
  throw new Error(row[COLUMNS].has(column) ? `The column "${column}" isn't shown in this widget: add it to the widget's columns in Grist. ${there}` : `There is no column "${column}" in ${row[TABLE] ? `the table "${row[TABLE]}"` : "this widget's table"}. ${there}`)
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

function tableRow(row: GristRow, columns: Columns, table?: string): GristTableRow {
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
      [TABLE]: table,
    } as GristTableRow
    rows.set(row, (own = new Proxy(target, handler)))
  }
  return own
}

/** What the table uses of `useGrist()`, whose rows are cells here. */
type Grist = { records: GristRow[] | null; currentTableId: string | null; listColumns: (tableId: string) => Promise<GristColumnInfo[]>; listTables: () => Promise<string[]>; fetchRows: (tableId: string) => Promise<GristRow[]> }

/** Another table's rows, all of them, or why there are none. */
async function readRows({ fetchRows, listTables }: Grist, table: string): Promise<GristRow[]> {
  try {
    return await fetchRows(table)
  } catch (error) {
    const there = await listTables().catch(() => null)
    if (there && !there.includes(table)) throw new Error(`There is no table "${table}" in this document. It has: ${there.join(", ")}.`, { cause: error })
    throw new Error(`useTable("${table}") could not read this table, which takes \`requiredAccess: "full"\`. Grist said: ${error instanceof Error ? error.message : String(error)}`, { cause: error })
  }
}

const NO_ROWS: readonly GristTableRow[] = Object.freeze([])
const NO_COLUMNS: Columns = new Map()

/** What was read of a table: its columns, and its rows unless it is the widget's own, whose rows Grist sends. */
type Read = { columns: Columns; json: string; rows: readonly GristRow[] | null; error?: Error }

/** A table, read once for all the components that show it. */
type Reader = {
  /** Null until it is read. */
  read: Read | null
  again: () => void
  /** Reads it, unless it was with these rows of the widget's own: a change in them may come with one here. */
  readWith: (records: unknown) => void
  /** Counts a component that shows it: the last to leave drops it. */
  use: () => () => void
}

/** The tables a page shows: another one under its id, the widget's own apart. */
type Page = { readers: Map<string, Reader>; changed: () => void; subscribe: (show: () => void) => () => void }
const pages = new WeakMap<Grist["listColumns"], Page>()

function pageOf({ listColumns }: Pick<Grist, "listColumns">): Page {
  let page = pages.get(listColumns)
  if (!page) {
    const shows = new Set<() => void>()
    const readers: Page["readers"] = new Map()
    // Grist sends the widget's rows again when a column's type changes, and nothing for a choice added, a format
    // changed or another table's row: they are read when the person comes back from elsewhere in Grist.
    const root = document.documentElement
    const readAll = () => readers.forEach((reader) => reader.again())
    const subscribe: Page["subscribe"] = (show) => {
      if (!shows.size) root.addEventListener("pointerenter", readAll)
      shows.add(show)
      return () => {
        shows.delete(show)
        if (!shows.size) root.removeEventListener("pointerenter", readAll)
      }
    }
    pages.set(listColumns, (page = { readers, subscribe, changed: () => shows.forEach((show) => show()) }))
  }
  return page
}

function readerOf(w: Grist, tableId: string, own: boolean): Reader {
  const { readers, changed } = pageOf(w)
  const key = own ? `the widget's ${tableId}` : tableId
  const known = readers.get(key)
  if (known) return known
  let [users, asked, got] = [0, 0, 0]
  let since: unknown = null
  const reader: Reader = {
    read: null,
    again() {
      const turn = ++asked
      const show = (next: Read) => {
        // One asked for later has answered already.
        if (turn < got) return
        got = turn
        if (next === reader.read) return
        reader.read = next
        changed()
      }
      // Below full access there are no columns: a value is read by its cell alone. A read that failed gives none either: those known stay.
      const listed = w.listColumns(tableId).then((all) => (all.length ? all : null), () => null)
      void Promise.all([own ? null : readRows(w, tableId), listed]).then(
        ([rows, list]) => {
          const was = reader.read
          const json = list ? JSON.stringify(list) : (was?.json ?? "")
          // The same Map while nothing in them changed, so that the rows made with it stay the same too.
          const columns = was?.json === json ? was.columns : new Map(list?.map((column) => [column.colId, column]))
          show(was?.columns === columns && was.rows === rows ? was : { columns, json, rows })
        },
        // What was read stays.
        (error: Error) => show(reader.read?.rows ? reader.read : { columns: NO_COLUMNS, json: "", rows: null, error }),
      )
    },
    readWith(records) {
      if (records === since) return
      since = records
      reader.again()
    },
    use() {
      users++
      readers.set(key, reader)
      return () => void (--users || readers.delete(key))
    },
  }
  // From now on: a part drawn below this component already knows that its rows are being read.
  readers.set(key, reader)
  return reader
}

/** Reads another table again, for all the components that show it: Grist doesn't say when it changes. */
export const readAgain = (w: Pick<Grist, "listColumns">, table: string): void => pageOf(w).readers.get(table)?.again()

/** Whether a table of the page isn't read yet: a part without rows can't say then that there are none, whatever filtered them. */
export function useReading(): boolean {
  const w = useGrist() as unknown as Grist
  const { readers, subscribe } = pageOf(w)
  return useSyncExternalStore(subscribe, () => [...readers.values()].some(({ read }) => !read)) || !w.records
}

/**
 * The rows the widget's section shows in Grist, in its order and with its
 * filters; or, with a table's id, all the rows of that one, in its own order.
 * And the table's columns. No row is given before they are read: `loading`
 * until then.
 *
 * Grist tells a widget of the changes in its own table only. Another one is
 * read again with them, when the pointer comes back to the widget, and when a
 * part of the kit writes to it; `reload()` does it for any other write.
 */
export function useTable(table?: string): { rows: readonly GristTableRow[]; columns: Columns; loading: boolean; reload: () => void } {
  if (table !== undefined && (typeof table !== "string" || !table)) throw new Error(`useTable() reads the table this widget shows, and useTable("Orders") the one with that id: it takes nothing else, and was given ${JSON.stringify(table)}.`)
  const w = useGrist() as unknown as Grist
  const { records, currentTableId } = w
  if (records?.[0] && !("cells" in records[0])) throw new Error("useTable() reads cells: declare the widget with `cells: true`.")
  const tableId = table ?? currentTableId
  const reader = tableId ? readerOf(w, tableId, table === undefined) : null
  const read = useSyncExternalStore(pageOf(w).subscribe, () => reader?.read ?? null)
  useEffect(() => reader?.use(), [reader])
  useEffect(() => {
    // Before its own rows come, the widget isn't connected.
    if (records) reader?.readWith(records)
  }, [reader, records])
  const from = table === undefined ? records : read?.rows
  const columns = read?.columns
  const rows = useMemo(() => (columns && from ? from.map((row) => tableRow(row, columns, table)) : null), [columns, from, table])
  if (read?.error) throw read.error
  return { rows: rows ?? NO_ROWS, columns: columns ?? NO_COLUMNS, loading: !rows, reload: reader?.again ?? nothing }
}

const nothing = () => {}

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
