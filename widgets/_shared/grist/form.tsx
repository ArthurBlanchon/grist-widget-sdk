/**
 * The reads the Bulk editor's one field needs: the rows its reference can
 * point to, and the table's own rows. A row's form is use-grist-form.ts.
 */
import { useEffect, useState } from "react"

import type { GristRowRecord } from "grist-widget-sdk"

import type { RefOption } from "@shared/grist/field"
import { display, type Field } from "@shared/grist/fields"
import { fromStored } from "@shared/stored"

type FetchRows = (tableId?: string) => Promise<GristRowRecord[]>

/** Where a Ref field's options are kept: its table and shown column. */
export const refKey = (f: Field) => `${f.refTable ?? ""}:${f.visibleCol ?? ""}`

/** A field whose cells name rows of another table: a Ref to choose from, or one only shown (a formula, a list, attachments). */
const pointsToRows = (f: Field) => Boolean(f.refTable) && (f.kind === "ref" || f.kind === "readonly")

/**
 * The rows each such field can point to, read per referenced table and shown
 * column, and again when `version` changes (a form that stays open: a file
 * attached or a row added since must find its name). A table that can't be
 * read leaves its fields without rows, and `onError` hears why.
 */
export function useRefOptions(
  fetchRows: FetchRows,
  fields: readonly Field[],
  version: unknown = 0,
  onError?: (err: unknown) => void,
): Record<string, RefOption[]> {
  const [options, setOptions] = useState<Record<string, RefOption[]>>({})
  const key = fields.filter(pointsToRows).map(refKey).join("|")
  useEffect(() => {
    let live = true
    const read = new Set<string>()
    for (const f of fields) {
      // Two fields that show the same column of the same table share one read.
      if (!pointsToRows(f) || !f.refTable || read.has(refKey(f))) continue
      read.add(refKey(f))
      const visible = f.visibleCol
      fetchRows(f.refTable).then(
        (rows) =>
          live &&
          setOptions((o) => ({
            ...o,
            [refKey(f)]: rows.map((r) => ({ id: r.id, label: (visible ? display(fromStored(r[visible])) : "") || `#${r.id}` })),
          })),
        (err: unknown) => live && onError?.(err),
      )
    }
    return () => {
      live = false
    }
    // key stands for the Ref fields' targets: refetch only when they or the version change.
    // onError is the caller's message, read when a read fails.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchRows, key, version])
  return options
}

/** A table's own rows by id, and the `version` they were read for: while it isn't the caller's, a newer read is on its way. */
export type StoredRows = { tableId: string; rows: ReadonlyMap<number, Record<string, unknown>>; version: unknown }

/**
 * The table's own rows by id, as stored: Grist sends a reference in the
 * section's rows as the text its column shows, not the row id. Read when
 * `enabled`, and again when `version` (the section's rows) changes.
 */
export function useStoredRows(
  fetchRows: FetchRows,
  tableId: string | null,
  enabled: boolean,
  version: unknown,
  onError: (err: unknown) => void,
): StoredRows | null {
  const [stored, setStored] = useState<StoredRows | null>(null)
  useEffect(() => {
    if (!tableId || !enabled) return
    let live = true
    fetchRows(tableId).then(
      (rows) => live && setStored({ tableId, rows: new Map(rows.map((r) => [r.id, r])), version }),
      (err: unknown) => live && onError(err),
    )
    return () => {
      live = false
    }
    // onError is the caller's message, read when it fails.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchRows, tableId, enabled, version])
  return stored && stored.tableId === tableId ? stored : null
}
