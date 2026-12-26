import { useEffect, useState } from "react"

import type { GristColumnInfo } from "grist-widget-sdk"

import type { Field } from "./fields"

/**
 * A row's form (form.tsx, record-sheet.tsx) as the widget's settings set it
 * (`formFields`, settings.ts), the same in every widget that has one: the
 * fields' order (`formOrder`), and the ones hidden from it (`formHidden`), to
 * fill in (`formRequired`) or only shown (`formReadOnly`), each a list of
 * column ids in the widget's options, saved for everyone. Hidden wins over the
 * others, and read-only over required.
 */
export type FormFields = { order: string[]; hidden: string[]; required: string[]; readOnly: string[] }

const strings = (saved: unknown): string[] => (Array.isArray(saved) ? saved.filter((c): c is string => typeof c === "string") : [])

export function readFormFields(options: Record<string, unknown> | null): FormFields {
  return { order: strings(options?.formOrder), hidden: strings(options?.formHidden), required: strings(options?.formRequired), readOnly: strings(options?.formReadOnly) }
}

/** What the settings may say of a field: a column nobody types in is read-only whatever they hold, and a field that is read-only, or a toggle, is never required. */
export function fieldRules({ colId, kind }: Field, { readOnly: set }: FormFields): { readOnly: boolean; mayRequire: boolean } {
  const readOnly = kind === "readonly" || set.includes(colId)
  return { readOnly, mayRequire: !readOnly && kind !== "bool" }
}

/** The table's columns as the form lists them: the saved order first, then the others in the table's order. */
export function formOrder(colIds: readonly string[], order: readonly string[]): string[] {
  return [...new Set([...order.filter((c) => colIds.includes(c)), ...colIds])]
}

/** The columns the form shows, in its order. */
export function formColumns(columns: ReadonlyMap<string, GristColumnInfo>, fields: FormFields): GristColumnInfo[] {
  return formOrder([...columns.keys()], fields.order)
    .filter((colId) => !fields.hidden.includes(colId))
    .map((colId) => columns.get(colId)!)
}

/** The table's columns by id: their types, names and options, read once and again when `version` changes. */
export function useTableColumns(
  listColumns: (tableId: string) => Promise<GristColumnInfo[]>,
  tableId: string | null | undefined,
  version: unknown = 0,
): ReadonlyMap<string, GristColumnInfo> {
  const [read, setRead] = useState<{ tableId: string; columns: ReadonlyMap<string, GristColumnInfo> } | null>(null)
  useEffect(() => {
    if (!tableId) return
    let live = true
    listColumns(tableId).then(
      (cols) => live && setRead({ tableId, columns: new Map(cols.map((c) => [c.colId, c])) }),
      // A read that fails keeps the columns already read: another table's never show.
      () => undefined,
    )
    return () => {
      live = false
    }
  }, [listColumns, tableId, version])
  return read && read.tableId === tableId ? read.columns : NO_COLUMNS
}

const NO_COLUMNS: ReadonlyMap<string, GristColumnInfo> = new Map()
