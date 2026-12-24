import { useCallback, useEffect, useState } from "react"

import type { GristRowRecord } from "grist-widget-sdk"

import { GristField, type RefOption } from "@shared/grist/field"
import { FilesField } from "@shared/grist/files-field"
import { display, type Field, type FormValue, type Shown } from "@shared/grist-fields"
import { fromStored } from "@shared/stored"

/**
 * A row edited as a form, each field by its column's type (Record editor,
 * Kanban board's side panel): the field, and the reads its references need.
 */

export type { RefOption }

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchRows, key, version])
  return options
}

/**
 * What `toForm` needs for a field: whether its cell is the table's own
 * (`stored`) or the section's, the language, and its referenced rows' labels
 * once read.
 */
export function shownFor(f: Field, options: Record<string, RefOption[]>, locale: string, stored: boolean): Shown {
  const rows = options[refKey(f)]
  return { stored, locale, label: (id) => rows?.find((o) => o.id === id)?.label }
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchRows, tableId, enabled, version])
  return stored && stored.tableId === tableId ? stored : null
}

/**
 * The fields still working (a file on its way to the document), each by
 * the name its form gives it: its column, with its row when the form shows
 * one row after another. A form saved meanwhile would leave the file out,
 * so it waits.
 */
export function useBusyFields(): [busy: ReadonlySet<string>, mark: (field: string, on: boolean) => void] {
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set())
  const mark = useCallback((field: string, on: boolean) => {
    setBusy((was) => {
      if (was.has(field) === on) return was
      const next = new Set(was)
      if (on) next.add(field)
      else next.delete(field)
      return next
    })
  }, [])
  return [busy, mark]
}

/** One field of the form: its label, the control its type takes (GristField, or FilesField for a row's files), and its error. */
export function FieldRow({
  field: f,
  value,
  options,
  error,
  onChange,
  labels,
  disabled = false,
  onBusy,
  onAddFiles,
  arriving,
  idPrefix = "field",
}: {
  field: Field
  value: FormValue
  options: RefOption[] | undefined
  error: string | null
  onChange: (v: FormValue) => void
  /** "None" in a list, and the hint on a field that can't be edited. */
  labels: { none: string; readOnly: string }
  /** Shown but not edited: a document open read-only. */
  disabled?: boolean
  /** Told when the field has files on their way to the document: the form waits to save (useBusyFields). */
  onBusy?: (busy: boolean) => void
  /** A files field's `onAdd` and `arriving`, for a form that shows a row after another. */
  onAddFiles?: (ids: string[], held: string[]) => void
  arriving?: boolean
  idPrefix?: string
}) {
  const id = `${idPrefix}-${f.colId}`
  const errorId = `${id}-error`
  const labelId = `${id}-label`
  const control = { field: f, value, onChange, id, options, labels, disabled, invalid: Boolean(error), describedBy: errorId, labelledBy: labelId }
  return (
    <div className="flex flex-col gap-1">
      {f.kind === "choiceList" || f.kind === "files" ? (
        <span id={labelId} className="text-sm font-medium">
          {f.label}
        </span>
      ) : (
        <label htmlFor={id} className="text-sm font-medium">
          {f.label}
        </label>
      )}
      {f.kind === "files" ? <FilesField {...control} onBusy={onBusy} onAdd={onAddFiles} arriving={arriving} /> : <GristField {...control} />}
      {error ? (
        <p id={errorId} className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
