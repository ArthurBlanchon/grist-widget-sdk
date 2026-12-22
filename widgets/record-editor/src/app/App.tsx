import { useEffect, useMemo, useState, type FormEvent } from "react"

import { defineGristWidget, type GristColumnInfo, useMessages } from "grist-widget-sdk"

import { LOCALES } from "@shared/i18n"
import { Alert, AlertDescription } from "@shared/ui/alert"
import { Badge } from "@shared/ui/badge"
import { Button } from "@shared/ui/button"

import { fieldOf, fromForm, sameValue, toForm, type Field, type FormValue } from "@shared/grist-fields"
import { FieldRow, refKey, useRefOptions } from "@shared/record-form"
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
  columns: [{ name: "Fields", allowMultiple: true, title: "Fields of the form" }],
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
  const fieldIds = useMemo(() => (Array.isArray(mapped) ? mapped : mapped ? [mapped] : []), [mapped])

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

  const fields = useMemo<Field[]>(
    () => (columns ? fieldIds.map((id) => fieldOf(columns.get(id) ?? { colId: id })) : []),
    [columns, fieldIds],
  )

  // The rows each Ref field can point to, labelled by the column the reference shows.
  const options = useRefOptions(fetchRows, fields)

  const record = w.record
  // Grist sends a reference as the text its column shows, not the row id:
  // the ids come from the table itself, read once and again when its rows
  // change (not on each move of the cursor).
  const hasRef = fields.some((f) => f.kind === "ref")
  const records = w.records
  const [refIds, setRefIds] = useState<{ tableId: string; rows: ReadonlyMap<number, Record<string, unknown>> } | null>(null)
  useEffect(() => {
    if (!tableId || !hasRef) return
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
  }, [fetchRows, tableId, hasRef, records])
  const adding = newFrom !== undefined && newFrom === (record?.id ?? null)
  const setAdding = (on: boolean) => setNewFrom(on ? (record?.id ?? null) : undefined)

  const key = adding ? NEW : record ? String(record.id) : null
  const original = useMemo<Record<string, FormValue>>(() => {
    const out: Record<string, FormValue> = {}
    const ids = refIds && refIds.tableId === tableId && record ? (refIds.rows.get(record.id as number) ?? null) : null
    for (const f of fields) {
      const cell = (record as Record<string, unknown> | null)?.[f.colId]
      out[f.colId] = toForm(f, adding ? null : f.kind === "ref" ? (ids ? ids[f.colId] : null) : cell)
    }
    return out
  }, [fields, record, adding, refIds, tableId])
  const draft = key ? (drafts[key] ?? {}) : {}
  const value = (f: Field) => (f.colId in draft ? draft[f.colId]! : original[f.colId]!)

  const parsed = fields.map((f) => ({ f, p: f.kind === "readonly" ? null : fromForm(f, value(f)) }))
  const changed = parsed.filter(({ f, p }) => p && (adding ? f.colId in draft : !sameValue(value(f), original[f.colId]!)))
  const invalid = parsed.some(({ p }) => p && !p.ok)
  const dirty = changed.length > 0

  function edit(colId: string, next: FormValue) {
    if (!key) return
    setSavedKey(null)
    setDrafts((d) => ({ ...d, [key]: { ...d[key], [colId]: next } }))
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
    if (!key || invalid || !dirty) return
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
        {columns === null ? <p className="text-sm text-muted-foreground">{t("loading")}</p> : null}
        {parsed.map(({ f, p }) => (
          <FieldRow
            key={f.colId}
            field={f}
            value={value(f)}
            options={f.refTable ? options[refKey(f)] : undefined}
            error={p && !p.ok ? t(p.error) : null}
            onChange={(v) => edit(f.colId, v)}
            labels={{ none: t("none"), readOnly: t("readOnly") }}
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
        <Button type="submit" disabled={saving || invalid || !dirty}>
          {saving ? t("saving") : t("save")}
        </Button>
      </footer>
    </form>
  )
}
