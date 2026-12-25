import { useEffect, useMemo, useState } from "react"

import { defineGristWidget, type GristColumnInfo, useMessages, useWidgetLanguage } from "grist-widget-sdk"
import { gristBulkUpdateRecordAction } from "grist-widget-sdk/actions"

import { GristField } from "@shared/grist/field"
import { fieldOf, fromForm, isHidden, sameValue, toForm, type FormValue } from "@shared/grist/fields"
import { LOCALES } from "@shared/i18n"
import { refKey, useRefOptions, useStoredRows } from "@shared/grist/form"
import { messages as formMessages } from "@shared/grist/messages"
import { Alert, AlertDescription } from "@shared/ui/alert"
import { Button } from "@shared/ui/button"
import { reportUrl } from "@shared/report-url"
import { WidgetNote, WidgetShell } from "@shared/grist/shell"

import { messages } from "./messages"

export const widget = defineGristWidget({
  title: "Bulk editor",
  description: "Set one column to one value on every row the section shows, after a confirmation, in one action you can undo.",
  reportUrl: reportUrl(),
  languages: LOCALES,
  requiredAccess: "full",
  columns: [{ name: "Target", title: "Column to set" }],
})

/** A row's cell: what to write, or what it held. */
type Change = { id: number; cell: unknown }
/** A change made: where, on how many rows, and what each held. */
type Done = { tableId: string; colId: string; count: number; undo: Change[] }

export default function App() {
  const w = widget.useGrist()
  const t = useMessages(messages)
  const tForm = useMessages(formMessages)
  const locale = useWidgetLanguage()
  const number = useMemo(() => new Intl.NumberFormat(locale), [locale])
  const colId = typeof w.mappings.Target === "string" ? w.mappings.Target : null

  const [column, setColumn] = useState<GristColumnInfo | null>(null)
  const { listColumns } = w
  const tableId = w.currentTableId
  useEffect(() => {
    if (!tableId || !colId) return
    let live = true
    listColumns(tableId).then(
      (cols) => live && setColumn(cols.find((c) => c.colId === colId) ?? { colId }),
      () => undefined,
    )
    return () => {
      live = false
    }
  }, [listColumns, tableId, colId])

  // The column read is the mapped one: never another's field for this column's cells.
  // Files are a row's own: they are not set in bulk.
  const field = useMemo(() => {
    const f = column && column.colId === colId ? fieldOf(column) : null
    return f?.kind === "files" ? { ...f, kind: "readonly" as const } : f
  }, [column, colId])
  const [value, setValue] = useState<FormValue | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<Done | null>(null)
  // A value typed for one column, its confirmation, its Undo and its error are not the next column's.
  const [typedFor, setTypedFor] = useState(colId)
  if (typedFor !== colId) {
    setTypedFor(colId)
    setValue(null)
    setConfirming(false)
    setDone(null)
    setError(null)
  }

  const { fetchRows } = w
  const records = w.records
  const ids = useMemo(() => (records ?? []).map((r) => r.id), [records])
  // The section's rows give a reference as the text it shows: the table's own
  // rows say what each cell holds (a row id, a time with its seconds), to
  // compare with the new value and to put back as it was. Read again when
  // the section's rows change, after each write of this widget (Grist may
  // confirm it before it sends the rows), and when the person asks again.
  const [asked, setAsked] = useState(0)
  const version = useMemo(() => ({ records, asked }), [records, asked])
  const [unread, setUnread] = useState<{ version: unknown; error: string } | null>(null)
  const notRead = (err: unknown) => setUnread({ version, error: err instanceof Error ? err.message : String(err) })
  const stored = useStoredRows(fetchRows, tableId ?? null, colId !== null, version, notRead)
  // Until the cells read are those of now, nothing is applied on what they were.
  const fresh = stored !== null && stored.version === version
  // The rows a reference can point to: it is chosen among them, not before they are read.
  const fields = useMemo(() => (field ? [field] : []), [field])
  const options = useRefOptions(fetchRows, fields, version, notRead)
  const ready = fresh && (field?.kind !== "ref" || options[refKey(field)] !== undefined)
  const readError =
    !ready && unread?.version === version ? (
      <Alert variant="destructive">
        <AlertDescription>{t("readFailed", { error: unread.error })}</AlertDescription>
        <Button size="sm" variant="outline" className="mt-2 justify-self-start" onClick={() => setAsked((n) => n + 1)}>
          {t("retry")}
        </Button>
      </Alert>
    ) : null

  const current = value ?? (field ? toForm(field, null) : "")
  const parsed = field && field.kind !== "readonly" ? fromForm(field, current) : null
  // What the cells will hold, as the form shows it: "1,234" typed is their 1234, and what the confirmation names.
  const set = field && parsed?.ok ? toForm(field, parsed.value, { stored: true }) : current
  /** The rows whose cell would change, with what to write and what each holds, and how many are left out for a hidden cell. */
  const changes = useMemo(() => {
    const apply: Change[] = []
    const undo: Change[] = []
    let hidden = 0
    if (!field || !colId || !stored) return { apply, undo, hidden }
    for (const id of ids) {
      const row = stored.rows.get(id)
      if (!row) continue
      // A cell the access rules hide is never written: what it holds can't be read, so Undo couldn't put it back.
      if (isHidden(row[colId], true)) hidden += 1
      else if (parsed?.ok && !sameValue(toForm(field, row[colId], { stored: true }), set)) {
        apply.push({ id, cell: parsed.value })
        undo.push({ id, cell: row[colId] })
      }
    }
    return { apply, undo, hidden }
  }, [field, colId, parsed, stored, ids, set])

  /** One BulkUpdateRecord: one action in Grist, so one undo there too. */
  async function write(tableId: string, colId: string, list: Change[]) {
    setBusy(true)
    setError(null)
    try {
      await w.applyActions([gristBulkUpdateRecordAction(tableId, list.map((c) => c.id), { [colId]: list.map((c) => c.cell) })])
      setAsked((n) => n + 1)
      return true
    } catch (err) {
      setError(t("failed", { error: err instanceof Error ? err.message : String(err) }))
      return false
    } finally {
      setBusy(false)
    }
  }

  async function apply() {
    const { apply, undo } = changes
    if (!tableId || !colId) return
    // The change is its table's and column's, whatever is mapped once it is written.
    if (await write(tableId, colId, apply)) setDone({ tableId, colId, count: apply.length, undo })
    setConfirming(false)
  }

  async function undo(made: Done) {
    if (await write(made.tableId, made.colId, made.undo)) setDone(null)
  }

  // An Undo is offered for the column it would change only.
  const made = done && done.tableId === tableId && done.colId === colId ? done : null

  if (!field || !colId || !stored) {
    return (
      <WidgetShell>
        {readError ?? <WidgetNote>{t("loading")}</WidgetNote>}
      </WidgetShell>
    )
  }

  const label = field.label
  // A reference is named by the row it points to, as its list offers it.
  const named = field.kind === "ref" && typeof set === "string" && set ? (options[refKey(field)]?.find((o) => String(o.id) === set)?.label ?? `#${set}`) : set
  const shown = typeof named === "string" ? named || t("blank") : Array.isArray(named) ? named.join(", ") || t("blank") : named ? t("yes") : t("no")

  return (
    <WidgetShell>
      <p className="text-sm text-muted-foreground">{t("scope", { n: ids.length })}</p>

      {field.kind === "readonly" ? (
        <p className="text-sm">{t("readOnly", { column: label })}</p>
      ) : (
        <div className="flex flex-col gap-1">
          <label id="value-label" htmlFor="value" className="text-sm font-medium">
            {t("newValue", { column: label })}
          </label>
          <GristField
            field={field}
            value={current}
            id="value"
            options={options[refKey(field)]}
            labels={{ none: t("blank"), readOnly: "" }}
            invalid={parsed !== null && !parsed.ok}
            describedBy="value-error"
            labelledBy="value-label"
            onChange={(v) => {
              setValue(v)
              setConfirming(false)
              setDone(null)
            }}
          />
          {parsed && !parsed.ok ? (
            <p id="value-error" className="text-xs text-destructive">
              {tForm(parsed.error)}
            </p>
          ) : null}
        </div>
      )}

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : (
        readError
      )}

      {changes.hidden > 0 && field.kind !== "readonly" ? <p className="text-sm text-muted-foreground">{t("hidden", { n: changes.hidden })}</p> : null}
      {made ? (
        <div role="status" className="flex flex-wrap items-center gap-2 rounded-lg border p-3 text-sm">
          <span className="flex-1">{t("done", { n: made.count })}</span>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void undo(made)}>
            {t("undo")}
          </Button>
        </div>
      ) : confirming ? (
        <div role="alertdialog" aria-labelledby="confirm" className="flex flex-col gap-2 rounded-lg border p-3">
          <p id="confirm" className="text-sm">
            {t("confirm", { column: label, value: shown, n: ids.length, count: number.format(changes.apply.length) })}
          </p>
          <div className="flex gap-2">
            <Button size="sm" disabled={busy || !ready} onClick={() => void apply()}>
              {busy ? t("applying") : t("yes")}
            </Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => setConfirming(false)}>
              {t("cancel")}
            </Button>
          </div>
        </div>
      ) : field.kind !== "readonly" ? (
        <Button className="self-start" disabled={!ready || !parsed?.ok || changes.apply.length === 0} onClick={() => setConfirming(true)}>
          {!ready ? t("loading") : changes.apply.length === 0 ? t("nothing") : t("apply", { n: changes.apply.length })}
        </Button>
      ) : null}
    </WidgetShell>
  )
}
