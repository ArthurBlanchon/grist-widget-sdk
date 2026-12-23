import { cellText, decodeGristValue, type GristColumnInfo } from "grist-widget-sdk"

/** What the placeholders read: the table's columns and cells, and the rows its references point to. */

type Cells = Record<string, unknown>
type Rows = ReadonlyMap<number, Cells>

/** A column's type, and for a reference the table it points to, the column it shows and that column's type. */
type Column = { type: string | undefined; target?: string; shows?: { colId: string; type: string | undefined } }

export type TableColumns = { tableId: string; columns: ReadonlyMap<string, Column> }
export type TableCells = { tableId: string; rows: Rows; targets: ReadonlyMap<string, Rows> }

const targetOf = (type: string | undefined) => /^(?:Ref|RefList):(.+)$/.exec(type ?? "")?.[1]

export async function readColumns(tableId: string, listColumns: (tableId: string) => Promise<GristColumnInfo[]>): Promise<TableColumns> {
  const own = await listColumns(tableId)
  const targets = new Set(own.map((c) => (c.visibleCol ? targetOf(c.type) : undefined)).filter((t) => t !== undefined))
  const types = new Map(await Promise.all([...targets].map(async (t) => [t, new Map((await listColumns(t)).map((c) => [c.colId, c.type]))] as const)))
  return {
    tableId,
    columns: new Map(
      own.map(({ colId, type, visibleCol }) => {
        const target = targetOf(type)
        return [colId, { type, target, shows: target && visibleCol ? { colId: visibleCol, type: types.get(target)?.get(visibleCol) } : undefined }]
      }),
    ),
  }
}

/** The cells as Grist stores them: each is decoded when an e-mail shows it. */
export async function readCells({ tableId, columns }: TableColumns, fetchRows: (tableId: string) => Promise<({ id: number } & Cells)[]>): Promise<TableCells> {
  const targets = new Set([...columns.values()].map((c) => (c.shows ? c.target : undefined)).filter((t) => t !== undefined))
  const read = async (id: string) => [id, new Map((await fetchRows(id)).map((r) => [r.id, r]))] as const
  const [[, rows], ...referenced] = await Promise.all([read(tableId), ...[...targets].map(read)])
  return { tableId, rows, targets: new Map(referenced) }
}

const stored = (value: unknown, type: string | undefined, locale: string) => cellText(decodeGristValue(value, { type }), locale)

/** A cell of the row as text, by its column's type: a reference is the text its column shows. */
export function textOf(row: Cells, colId: string, { type, target, shows }: Column, { targets }: TableCells, locale: string): string {
  const raw = row[colId]
  const ids = typeof raw === "number" ? [raw] : Array.isArray(raw) && raw[0] === "L" ? raw.slice(1) : null
  if (!target || !ids) return stored(raw, type, locale)
  return ids
    .map((id: number) => (!id ? "" : shows ? stored(targets.get(target)?.get(id)?.[shows.colId], shows.type, locale) : `${target}[${id}]`))
    .filter(Boolean)
    .join(", ")
}
