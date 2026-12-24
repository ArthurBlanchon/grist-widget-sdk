import { useEffect, useId, useMemo, useState, type FormEvent } from "react"

import { defineGristWidget, type GristColumnInfo, useMessages, useWidgetLanguage } from "grist-widget-sdk"

import { LOCALES } from "@shared/i18n"
import { Alert, AlertDescription } from "@shared/ui/alert"
import { Badge } from "@shared/ui/badge"
import { Button } from "@shared/ui/button"

import { fieldOf, fromForm, sameValue, toForm, type Field, type FormValue } from "@shared/grist-fields"
import { FieldRow, refKey, shownFor, useBusyFields, useRefOptions } from "@shared/record-form"
import { formColumns, FormFieldsSettings, readFormFields, useTableColumns } from "@shared/form-fields"
import { reportUrl } from "@shared/report-url"
import { messages } from "./messages"

export const widget = defineGristWidget({
  title: "Record editor",
  description: "Edit the selected row in a form, each field typed by its column, with Save and Cancel; or add a row.",
  reportUrl: reportUrl(),
  languages: LOCALES,
  requiredAccess: "full",
  // It shows the row selected in another section: unlinked, it would show one row for good.
  requiredLinking: "target",
  // Grist's "Open configuration" opens the Settings view: the form's fields, when Fields maps none.
  hasCustomOptions: true,
  // Unmapped, the form shows every column of the table, as its settings order and hide them.
  columns: [{ name: "Fields", allowMultiple: true, optional: true, title: "Fields of the form (none: every column)" }],
})

type Drafts = Record<string, Record<string, FormValue>>

const NEW = "new"

export default function App() {
  const w = widget.useGrist()
  const t = useMessages(messages)
  const tableId = w.currentTableId
  // Stable methods (the SDK keeps them across renders), so the effects below run only when their inputs change.
  const { listColumns, fetchRows } = w
  const mapped = w.mappings.Fields
  const mappedIds = useMemo(() => (Array.isArray(mapped) ? mapped : mapped ? [mapped] : []), [mapped])
  // No field mapped: every column of the table, in the settings' order, without the hidden ones.
  const allColumns = mappedIds.length === 0

  const [columns, setColumns] = useState<Map<string, GristColumnInfo> | null>(null)
  const [drafts, setDrafts] = useState<Drafts>({})
  // New was pressed while this row (or none) was selected; selecting another row leaves the new row's form.
  const [newFrom, setNewFrom] = useState<number | null | undefined>(undefined)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedKey, setSavedKey] = useState<string | null>(null)

  // The table's columns: types, labels, choices, referenced tables.
  useEffect(() => {
    if (!tableId) return
    let live = true
    listColumns(tableId).then(
      (cols) => live && setColumns(new Map(cols.map((c) => [c.colId, c]))),
      (err: unknown) => live && setError(String(err instanceof Error ? err.message : err)),
    )
    return () => {
      live = false
    }
  }, [listColumns, tableId])

  const formFields = useMemo(() => readFormFields(w.widgetOptions), [w.widgetOptions])
  const fields = useMemo<Field[]>(() => {
    if (!columns) return []
    if (!allColumns) return mappedIds.map((id) => fieldOf(columns.get(id) ?? { colId: id }))
    return formColumns(columns, formFields).map((c) => fieldOf(c))
  }, [columns, allColumns, mappedIds, formFields])

  // Grist sends a widget only the mapped columns, a reference as what its
  // column shows (not the row id), an attachment as its id. So the table's
  // own rows are read for every column when no field is mapped, and with a
  // mapping for a reference to edit (its row id) and for attachments (their
  // names). A mapped reference only shown stays the section's: its text is
  // there, whatever the person may read of the referenced table.
  const stored = (f: Field) => allColumns || f.kind === "ref" || f.refTable === "_grist_Attachments"
  // The rows those fields point to, labelled by the column they show, read
  // again with the section's rows: a file attached since has its name.
  const options = useRefOptions(fetchRows, fields.filter(stored), w.records)
  const locale = useWidgetLanguage()

  const record = w.record
  // The table's own rows, read once and again when its rows change (not on each move of the cursor).
  const fromTable = allColumns || fields.some(stored)
  const records = w.records
  const [refIds, setRefIds] = useState<{ tableId: string; rows: ReadonlyMap<number, Record<string, unknown>> } | null>(null)
  useEffect(() => {
    if (!tableId || !fromTable) return
    let live = true
    fetchRows(tableId).then(
      (rows) => live && setRefIds({ tableId, rows: new Map(rows.map((r) => [r.id, r])) }),
      (err: unknown) => live && setError(t("readFailed", { error: err instanceof Error ? err.message : String(err) })),
    )
    return () => {
      live = false
    }
    // t is stable for a locale.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchRows, tableId, fromTable, records])
  const adding = newFrom !== undefined && newFrom === (record?.id ?? null)
  const setAdding = (on: boolean) => setNewFrom(on ? (record?.id ?? null) : undefined)

  const key = adding ? NEW : record ? String(record.id) : null
  const original = useMemo<Record<string, FormValue>>(() => {
    const out: Record<string, FormValue> = {}
    const ids = refIds && refIds.tableId === tableId && record ? (refIds.rows.get(record.id as number) ?? null) : null
    for (const f of fields) {
      const cell = stored(f) ? (ids ? ids[f.colId] : null) : (record as Record<string, unknown> | null)?.[f.colId]
      out[f.colId] = toForm(f, adding ? null : cell, shownFor(f, options, locale, stored(f)))
    }
    return out
    // stored() reads allColumns only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fields, record, adding, refIds, tableId, allColumns, options, locale])
  // The row's stored cells are read: what a files field adds to.
  const read = adding || Boolean(refIds && refIds.tableId === tableId && record && refIds.rows.has(record.id as number))
  // The files on their way, by row and column: an upload may end after its row was left.
  const [busyFields, markBusy] = useBusyFields()
  const arriving = (f: Field) => busyFields.has(`${key}:${f.colId}`)
  const uploading = fields.some(arriving)
  const draft = key ? (drafts[key] ?? {}) : {}
  const value = (f: Field) => (f.colId in draft ? draft[f.colId]! : original[f.colId]!)

  const parsed = fields.map((f) => ({ f, p: f.kind === "readonly" ? null : fromForm(f, value(f)) }))
  const changed = parsed.filter(({ f, p }) => p && (adding ? f.colId in draft : !sameValue(value(f), original[f.colId]!)))
  // Only an edit can be wrong: text Grist holds in a number column, left as it is, never blocks Save.
  const wrong = new Set(changed.filter(({ p }) => p && !p.ok).map(({ f }) => f.colId))
  const invalid = wrong.size > 0
  const dirty = changed.length > 0

  function edit(colId: string, next: FormValue) {
    if (!key) return
    setSavedKey(null)
    setDrafts((d) => ({ ...d, [key]: { ...d[key], [colId]: next } }))
  }

  /** Files that arrived join their row's list as it is then: the row may have been left, and its files changed, meanwhile. */
  function addFiles(rowKey: string, colId: string, ids: string[], held: string[]) {
    setSavedKey(null)
    setDrafts((d) => {
      const now = d[rowKey]?.[colId]
      const list = Array.isArray(now) ? now : held
      return { ...d, [rowKey]: { ...d[rowKey], [colId]: [...list, ...ids.filter((id) => !list.includes(id))] } }
    })
  }

  function discard() {
    if (!key) return
    setError(null)
    setDrafts((d) => {
      const rest = { ...d }
      delete rest[key]
      return rest
    })
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (!key || invalid || !dirty || uploading) return
    const cells: Record<string, unknown> = {}
    for (const { f, p } of changed) if (p?.ok) cells[f.colId] = p.value
    setSaving(true)
    setError(null)
    try {
      if (adding) {
        const created = await w.table.create({ fields: cells })
        const id = Array.isArray(created) ? created[0]?.id : created.id
        discard()
        setAdding(false)
        if (id) await w.setCursorPosition({ rowId: id })
      } else {
        await w.table.update({ id: record!.id, fields: cells })
        // The saved references, until the table is read again.
        setRefIds((r) => {
          if (!r) return r
          const rows = new Map(r.rows)
          rows.set(record!.id as number, { ...rows.get(record!.id as number), ...cells })
          return { ...r, rows }
        })
        discard()
        setSavedKey(key)
      }
    } catch (err) {
      setError(t("saveFailed", { error: err instanceof Error ? err.message : String(err) }))
    } finally {
      setSaving(false)
    }
  }

  function startNew() {
    setError(null)
    setAdding(true)
  }

  if (!key) {
    return (
      <main className="flex h-svh flex-col items-center justify-center gap-3 bg-background p-6 text-center text-foreground">
        <p className="max-w-sm text-sm text-muted-foreground">{t("noRow")}</p>
        <Button onClick={startNew}>{t("new")}</Button>
      </main>
    )
  }

  return (
    <form onSubmit={save} className="flex h-svh min-h-0 flex-col bg-background text-foreground" aria-busy={saving}>
      <header className="flex items-center gap-2 border-b px-4 py-3">
        <h1 className="flex-1 truncate text-base font-medium">{adding ? t("newTitle") : t("title", { id: record!.id })}</h1>
        {dirty ? <Badge variant="secondary">{t("unsaved")}</Badge> : savedKey === key ? <Badge variant="outline">{t("saved")}</Badge> : null}
        <Button type="button" size="sm" variant="ghost" onClick={startNew} disabled={adding}>
          {t("new")}
        </Button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        {columns === null || (allColumns && !adding && !refIds) ? <p className="text-sm text-muted-foreground">{t("loading")}</p> : null}
        {parsed.map(({ f, p }) => (
          <FieldRow
            // A row's files are its own: an upload that ends after another row is shown stays the first row's.
            key={f.kind === "files" ? `${key}:${f.colId}` : f.colId}
            field={f}
            value={value(f)}
            options={f.refTable ? options[refKey(f)] : undefined}
            error={p && !p.ok && wrong.has(f.colId) ? t(p.error) : null}
            onChange={(v) => edit(f.colId, v)}
            // A row not read yet doesn't say it has no file.
            labels={{ none: f.kind === "files" && !read ? t("loading") : t("none"), readOnly: t("readOnly") }}
            // A file added is uploaded at once and joins the row's files: not to a
            // document open read-only, nor before the row's files are read.
            disabled={f.kind === "files" && (w.readOnly || !read)}
            onBusy={(on) => markBusy(`${key}:${f.colId}`, on)}
            onAddFiles={key ? (ids, held) => addFiles(key, f.colId, ids, held) : undefined}
            arriving={arriving(f)}
          />
        ))}
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
      </div>

      <footer className="flex items-center justify-end gap-2 border-t px-4 py-3">
        <Button type="button" variant="outline" onClick={adding ? () => (discard(), setAdding(false)) : discard} disabled={saving || (!dirty && !adding)}>
          {t("cancel")}
        </Button>
        <Button type="submit" disabled={saving || invalid || !dirty || uploading}>
          {saving ? t("saving") : t("save")}
        </Button>
      </footer>
    </form>
  )
}

/**
 * The Record editor's settings, in the SDK's Settings view (Grist's "Open
 * configuration"): with no column mapped to Fields, the form's fields, each
 * shown or hidden, in their order; with Fields mapped, the mapping decides.
 */
export function Settings() {
  const w = widget.useGrist()
  const t = useMessages(messages)
  const id = useId()
  const columns = useTableColumns(w.listColumns, w.currentTableId)
  const [error, setError] = useState<string | null>(null)
  const mapped = w.mappings.Fields
  const anyMapped = Array.isArray(mapped) ? mapped.length > 0 : Boolean(mapped)

  async function save(patch: Record<string, unknown>) {
    setError(null)
    try {
      await w.patchWidgetOptions(patch)
    } catch (err) {
      setError(t("saveSettingsFailed", { error: err instanceof Error ? err.message : String(err) }))
    }
  }

  return (
    <div className="flex max-w-xs flex-col gap-2 text-sm">
      {anyMapped ? (
        <p className="text-muted-foreground">{t("formMapped")}</p>
      ) : (
        <FormFieldsSettings
          id={id}
          columns={columns}
          fields={readFormFields(w.widgetOptions)}
          disabled={w.readOnly || w.optionsIssue !== null}
          save={(patch) => void save(patch)}
          t={t}
        />
      )}
      {error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
