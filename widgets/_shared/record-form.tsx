import { useEffect, useState } from "react"

import type { GristRowRecord } from "grist-widget-sdk"

import { display, type Field, type FormValue, type Shown } from "@shared/grist-fields"
import { fromStored } from "@shared/stored"
import { Button } from "@shared/ui/button"
import { Input } from "@shared/ui/input"
import { NativeSelect, NativeSelectOption } from "@shared/ui/native-select"
import { Switch } from "@shared/ui/switch"
import { Textarea } from "@shared/ui/textarea"

/**
 * A row edited as a form, each field by its column's type (Record editor,
 * Kanban board's side panel): the field, and the reads its references need.
 */

/** A row a reference can point to, labelled by the column it shows. */
export type RefOption = { id: number; label: string }

type FetchRows = (tableId?: string) => Promise<GristRowRecord[]>

/** Where a Ref field's options are kept: its table and shown column. */
export const refKey = (f: Field) => `${f.refTable ?? ""}:${f.visibleCol ?? ""}`

/** A field whose cells name rows of another table: a Ref to choose from, or one only shown (a formula, a list, attachments). */
const pointsToRows = (f: Field) => Boolean(f.refTable) && (f.kind === "ref" || f.kind === "readonly")

/**
 * The rows each such field can point to, read per referenced table and shown
 * column, and again when `version` changes (a form that stays open: a file
 * attached or a row added since must find its name).
 */
export function useRefOptions(fetchRows: FetchRows, fields: readonly Field[], version: unknown = 0): Record<string, RefOption[]> {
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
        () => undefined,
      )
    }
    return () => {
      live = false
    }
    // key stands for the Ref fields' targets: refetch only when they or the version change.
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
): { tableId: string; rows: ReadonlyMap<number, Record<string, unknown>> } | null {
  const [stored, setStored] = useState<{ tableId: string; rows: ReadonlyMap<number, Record<string, unknown>> } | null>(null)
  useEffect(() => {
    if (!tableId || !enabled) return
    let live = true
    fetchRows(tableId).then(
      (rows) => live && setStored({ tableId, rows: new Map(rows.map((r) => [r.id, r])) }),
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

/** One field of the form: its label, the control its type takes, and its error. */
export function FieldRow({
  field: f,
  value,
  options,
  error,
  onChange,
  labels,
  disabled = false,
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
  idPrefix?: string
}) {
  const id = `${idPrefix}-${f.colId}`
  const errorId = `${id}-error`
  const common = { id, disabled, "aria-invalid": error ? true : undefined, "aria-describedby": error ? errorId : undefined }
  const text = typeof value === "string" ? value : ""

  let control
  switch (f.kind) {
    case "bool":
      control = <Switch id={id} disabled={disabled} checked={value === true} onCheckedChange={(c) => onChange(c === true)} />
      break
    case "longText":
      control = <Textarea {...common} value={text} onChange={(e) => onChange(e.target.value)} />
      break
    case "number":
    case "int":
      control = <Input {...common} inputMode={f.kind === "int" ? "numeric" : "decimal"} value={text} onChange={(e) => onChange(e.target.value)} />
      break
    case "date":
      control = <Input {...common} type="date" value={text} onChange={(e) => onChange(e.target.value)} />
      break
    case "datetime":
      control = <Input {...common} type="datetime-local" value={text} onChange={(e) => onChange(e.target.value)} />
      break
    case "choice": {
      const choices = text && !f.choices.includes(text) ? [...f.choices, text] : f.choices
      control = (
        <NativeSelect {...common} value={text} onChange={(e) => onChange(e.target.value)}>
          <NativeSelectOption value="">{labels.none}</NativeSelectOption>
          {choices.map((c) => (
            <NativeSelectOption key={c} value={c}>
              {c}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      )
      break
    }
    case "choiceList": {
      const chosen = Array.isArray(value) ? value : []
      const choices = [...f.choices, ...chosen.filter((c) => !f.choices.includes(c))]
      control = (
        <div role="group" aria-labelledby={`${id}-label`} className="flex flex-wrap gap-1">
          {choices.map((c) => {
            const on = chosen.includes(c)
            return (
              <Button
                key={c}
                type="button"
                size="sm"
                variant={on ? "secondary" : "outline"}
                aria-pressed={on}
                disabled={disabled}
                onClick={() => onChange(on ? chosen.filter((x) => x !== c) : [...chosen, c])}
              >
                {c}
              </Button>
            )
          })}
        </div>
      )
      break
    }
    case "ref": {
      const list = options ?? (text ? [{ id: Number(text), label: `#${text}` }] : [])
      control = (
        <NativeSelect {...common} value={text} onChange={(e) => onChange(e.target.value)}>
          <NativeSelectOption value="">{labels.none}</NativeSelectOption>
          {list.map((o) => (
            <NativeSelectOption key={o.id} value={String(o.id)}>
              {o.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      )
      break
    }
    case "readonly":
      control = <Input id={id} readOnly value={text} title={labels.readOnly} className="bg-muted" />
      break
    default:
      control = <Input {...common} value={text} onChange={(e) => onChange(e.target.value)} />
  }

  return (
    <div className="flex flex-col gap-1">
      {f.kind === "choiceList" ? (
        <span id={`${id}-label`} className="text-sm font-medium">
          {f.label}
        </span>
      ) : (
        <label htmlFor={id} className="text-sm font-medium">
          {f.label}
        </label>
      )}
      {control}
      {error ? (
        <p id={errorId} className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
