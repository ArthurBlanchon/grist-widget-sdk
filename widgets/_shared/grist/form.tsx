import { useEffect, useState, type ReactNode } from "react"

import { useMessages, type GristRowRecord } from "grist-widget-sdk"

import { GristField, type RefOption } from "@shared/grist/field"
import { FilesField } from "@shared/grist/files-field"
import { display, isHidden, toForm, type Field, type FormValue, type Shown } from "@shared/grist/fields"
import type { FormState } from "@shared/grist/form-state"
import { fromStored } from "@shared/stored"

import { messages } from "./messages"

/**
 * A row edited as a form, each field by its column's type: the catalog's
 * one form (the side panel of a card or a task, the Record editor). The
 * widget holds the draft and decides when to write; `formState()` reads
 * the form (form-state.ts) and `GristForm` draws it. Also here: the reads
 * its references need.
 */

export { formState, type FormState } from "@shared/grist/form-state"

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
    // oxlint-disable-next-line react-hooks/exhaustive-deps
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

/**
 * The row's values as the form shows them, a field at a time: `read` gives
 * its cell and whether it is the table's own (`stored`) or the section's.
 */
export function formValues(
  fields: readonly Field[],
  read: (field: Field) => { cell: unknown; stored: boolean },
  options: Record<string, RefOption[]>,
  locale: string,
): Record<string, FormValue> {
  const out: Record<string, FormValue> = {}
  for (const f of fields) {
    const { cell, stored } = read(f)
    out[f.colId] = toForm(f, cell, shownFor(f, options, locale, stored))
  }
  return out
}

/** The fields whose cell the document's access rules hide in this row, read as `formValues` reads: for `formState`. */
export function hiddenFields(fields: readonly Field[], read: (field: Field) => { cell: unknown; stored: boolean }): ReadonlySet<string> {
  const out = new Set<string>()
  for (const f of fields) {
    const { cell, stored } = read(f)
    if (isHidden(cell, stored)) out.add(f.colId)
  }
  return out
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

/** What a person changed in a row, and the files on their way to it, until saved or cancelled. */
export type FormDraft = {
  /** The fields changed: `formState`'s draft. */
  values: Readonly<Record<string, FormValue>>
  edit: (colId: string, value: FormValue) => void
  /** A file is on its way to the document. A form saved meanwhile would leave it out, so it waits. */
  uploading: boolean
  /** Once saved or cancelled. The files still on their way were the draft's: they go with it. */
  drop: () => void
  /** What a files field of the row takes (GristForm's `own`). */
  files: (colId: string) => Pick<FieldOwn, "key" | "onBusy" | "onAddFiles" | "arriving">
}

/**
 * The draft of the row shown, and one kept for each row left unsaved: a
 * form may show a row after another. An upload may end after its row was
 * left, and it joins that row; or after its draft was dropped, and it
 * joins nothing, neither the row nor its next draft.
 */
export function useFormDraft(row: string): FormDraft {
  const [drafts, setDrafts] = useState<Record<string, Record<string, FormValue>>>({})
  // The files fields with files on their way.
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set())
  // How many of a row's drafts were dropped with files on their way: the next one has a name they don't know.
  const [dropped, setDropped] = useState<Record<string, number>>({})
  const name = `${row}#${dropped[row] ?? 0}`
  const values = drafts[name] ?? NOTHING
  const uploading = [...busy].some((key) => key.startsWith(`${name}:`))

  const set = (colId: string, next: (now: FormValue | undefined) => FormValue) =>
    setDrafts((d) => ({ ...d, [name]: { ...d[name], [colId]: next(d[name]?.[colId]) } }))

  return {
    values,
    edit: (colId, value) => set(colId, () => value),
    uploading,
    drop: () => {
      if (uploading) setDropped((d) => ({ ...d, [row]: (d[row] ?? 0) + 1 }))
      setDrafts((d) => {
        const rest = { ...d }
        delete rest[name]
        return rest
      })
    },
    files: (colId) => {
      // A row's files are its own, and so are a draft's: the field starts afresh with either.
      const key = `${name}:${colId}`
      return {
        key,
        onBusy: (on) =>
          setBusy((was) => {
            if (was.has(key) === on) return was
            const now = new Set(was)
            if (on) now.add(key)
            else now.delete(key)
            return now
          }),
        // They join the row's list as it is then: its files may have changed meanwhile.
        onAddFiles: (ids, held) =>
          set(colId, (now) => {
            const list = Array.isArray(now) ? now : held
            return [...list, ...ids.filter((id) => !list.includes(id))]
          }),
        arriving: busy.has(key),
      }
    },
  }
}

const NOTHING: Readonly<Record<string, FormValue>> = {}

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
  /** Told when the field has files on their way to the document: the form waits to save (useFormDraft). */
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

/** What one field takes that the others don't: a files field's uploads, a state of its own. */
export type FieldOwn = {
  /** Remounts the field when it changes: a row's files are that row's. */
  key?: string
  disabled?: boolean
  /** In place of "None": a list not read yet. */
  none?: string
  onBusy?: (busy: boolean) => void
  onAddFiles?: (ids: string[], held: string[]) => void
  arriving?: boolean
}

/**
 * The form's fields, one under another: each with its label, the control
 * its type takes and, once edited into a value that can't be written, why.
 * The widget draws what is around them (a title, Save) and holds the draft.
 * The form says its own words (messages.ts): a widget passes it none.
 */
export function GristForm({
  state,
  options,
  onChange,
  disabled = false,
  idPrefix,
  own,
  after,
}: {
  state: FormState
  /** The rows each reference can point to (useRefOptions). */
  options: Record<string, RefOption[]>
  onChange: (colId: string, value: FormValue) => void
  /** Shown but not edited: a document open read-only. */
  disabled?: boolean
  idPrefix?: string
  own?: (field: Field) => FieldOwn
  /** Drawn under a field: a link to open. */
  after?: (field: Field, value: FormValue) => ReactNode
}) {
  const t = useMessages(messages)
  return (
    <>
      {state.parsed.map(({ field }) => {
        // A hidden cell is read, not edited, whatever its column's type.
        const hidden = state.hidden.has(field.colId)
        const f: Field = hidden ? { ...field, kind: "readonly" } : field
        const { key, none, ...mine } = own?.(field) ?? {}
        const value = state.value(f.colId)
        const why = state.wrong.get(f.colId)
        const under = after?.(f, value)
        const row = (
          <FieldRow
            key={key ?? f.colId}
            idPrefix={idPrefix}
            field={f}
            value={value}
            options={f.refTable ? options[refKey(f)] : undefined}
            error={why ? t(why) : null}
            onChange={(v) => onChange(f.colId, v)}
            labels={{ none: none ?? t("none"), readOnly: t(hidden ? "hiddenField" : "readOnlyField") }}
            disabled={mine.disabled ?? disabled}
            onBusy={mine.onBusy}
            onAddFiles={mine.onAddFiles}
            arriving={mine.arriving}
          />
        )
        return under ? (
          <div key={key ?? f.colId} className="flex flex-col gap-1">
            {row}
            {under}
          </div>
        ) : (
          row
        )
      })}
    </>
  )
}
