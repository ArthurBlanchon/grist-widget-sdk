import { useMemo, useState } from "react"

import { defineGristWidget, gristErrorText, GristWriteError, useMessages, useWidgetLanguage, type GristCell } from "grist-widget-sdk"
import { gristBulkUpdateRecordAction } from "grist-widget-sdk/actions"

import { cellLine, useCellLabels } from "@shared/grist/cell"
import { FieldControl } from "@shared/grist/field"
import { fieldOf, sameValue, type Field, type FormValue } from "@shared/grist/fields"
import { useTableColumns } from "@shared/grist/form-settings"
import { LOCALES } from "@shared/i18n"
import { asColumn, EMPTY, refKey, toCell, toValue, useRefOptions } from "@shared/grist/use-grist-form"
import { formMessages } from "@shared/grist/form-messages"
import { Alert, AlertDescription } from "@shared/ui/alert"
import { Button } from "@shared/ui/button"
import { reportUrl } from "@shared/report-url"
import { SettingsButton } from "@shared/grist/settings-view"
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

/** What a change did to a row's cell, as Grist stores it: before (`held`) and after (`kept`). */
type Changed = { id: number; held: unknown; kept: unknown }
/** A change made: where, on how many rows, and what to undo, null when it couldn't be read. Once undone, how many cells were left. */
type Done = { tableId: string; colId: string; n: number; was: Changed[] | null; left?: number }

/** The cell already has the value to set. As the form reads it: "1,234" typed is a cell's 1234. */
const has = (field: Field, cell: GristCell, set: GristCell) => (cell.kind === "empty" || "value" in cell) && sameValue(toValue(field, cell), toValue(field, set))

export default function App() {
  const w = widget.useGrist()
  const t = useMessages(messages)
  const tForm = useMessages(formMessages)
  const labels = useCellLabels()
  const locale = useWidgetLanguage()
  const number = useMemo(() => new Intl.NumberFormat(locale), [locale])
  const colId = typeof w.mappings.Target === "string" ? w.mappings.Target : null
  const tableId = w.currentTableId

  const [done, setDone] = useState<Done | null>(null)
  // The column read is the mapped one: never another's field for this column's cells.
  const table = useTableColumns(w.listColumns, tableId, colId)
  const column = table.columns.get(colId ?? "")
  const field = useMemo(() => {
    const f = column && { ...fieldOf(column), shows: column.shows }
    // Files are a row's own, and so is a list of references: they are not set in bulk.
    return f?.kind === "files" || f?.kind === "refList" ? { ...f, kind: "readonly" as const } : f
  }, [column])
  const [value, setValue] = useState<FormValue | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // A value typed for one column, its confirmation, its Undo and its error are not the next column's.
  const [typedFor, setTypedFor] = useState(colId)
  if (typedFor !== colId) {
    setTypedFor(colId)
    setValue(null)
    setConfirming(false)
    setDone(null)
    setError(null)
  }

  // Nor is a text the value of a column that has just become a date: its box would show nothing of it.
  const [typedAs, setTypedAs] = useState(field?.kind)
  if (field && typedAs !== field.kind) {
    setTypedAs(field.kind)
    setValue(null)
  }

  // The rows a reference can point to: it is chosen among them, not before they are read.
  const [asked, setAsked] = useState(0)
  const refs = useRefOptions(column && field?.kind === "ref" ? [column] : [], asked)
  const refRows = field ? refs[refKey(field)] : undefined
  const ready = field?.kind !== "ref" || refRows?.rows !== undefined

  /** The value to set, as its control holds it and as a cell, or why it can't be one; the rows it would change, and how many are left out for a hidden cell. */
  const { current, next, change, hidden, total } = useMemo(() => {
    const rows = (w.mappedRecords ?? []).map(({ id, cells }) => ({ id, cell: field && cells.Target ? asColumn(field, cells.Target) : EMPTY }))
    const current = value ?? (field ? toValue(field, EMPTY) : "")
    const next = field && field.kind !== "readonly" ? toCell(field, current) : EMPTY
    const hidden = rows.filter(({ cell }) => cell.kind === "hidden").length
    if (!field || typeof next === "string") return { current, next, change: [], hidden, total: rows.length }
    const change = rows.filter(({ cell }) => cell.kind !== "hidden" && !has(field, cell, next))
    return { current, next, change, hidden, total: rows.length }
  }, [w.mappedRecords, field, value])

  async function run(write: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await write()
    } catch (err) {
      const conflict = err instanceof GristWriteError && err.reason === "conflict"
      setError(conflict ? t("changed") : t("failed", { error: gristErrorText(err) }))
    } finally {
      setBusy(false)
      setConfirming(false)
    }
  }

  /** What each row's cell holds, as Grist stores it: a text kept in a date column is a value that `update()` wouldn't take. */
  async function stored(tableId: string, colId: string) {
    const table = await w.fetchRows(tableId, { columnar: true })
    return new Map(table.id?.map((id, i) => [id as number, table[colId]?.[i]]))
  }

  const apply = () =>
    run(async () => {
      if (!tableId || !colId || typeof next === "string") return
      const held = await stored(tableId, colId)
      // One action in Grist, so one undo there too. A cell that isn't what the count was made on refuses it all.
      const seen = change.map(({ id, cell }) => ({ id, cells: { [colId]: cell } }))
      await w.getTable(tableId).update(change.map(({ id }) => ({ id, fields: { [colId]: next } })), { seen, alert: false })
      // Not always the value sent: an empty column takes its type from it, and a column's own formula may clean it.
      // The change is made whether or not this read succeeds: without it, there is no telling later whose value a cell holds.
      const kept = await stored(tableId, colId).catch(() => null)
      setDone({ tableId, colId, n: change.length, was: kept && change.map(({ id }) => ({ id, held: held.get(id), kept: kept.get(id) })) })
    })

  /** Puts back the cells that still hold what the change left there: another one made since is someone's. */
  const undo = (change: Done, was: Changed[]) =>
    run(async () => {
      const { tableId, colId } = change
      const now = await stored(tableId, colId)
      const there = was.filter(({ id }) => now.has(id))
      const back = there.filter(({ id, kept }) => JSON.stringify(now.get(id)) === JSON.stringify(kept))
      if (back.length) await w.applyActions([gristBulkUpdateRecordAction(tableId, back.map(({ id }) => id), { [colId]: back.map(({ held }) => held) })], { alert: false })
      setDone({ ...change, left: there.length - back.length })
    })

  // An Undo is offered for the column it would change only.
  const made = done && done.tableId === tableId && done.colId === colId ? done : null

  const said = error ? (
    <Alert variant="destructive">
      <AlertDescription>{error}</AlertDescription>
    </Alert>
  ) : null

  if (!field || !w.mappedRecords) {
    return (
      <WidgetShell>
        <header className="flex justify-end">
          <SettingsButton />
        </header>
        {said}
        <WidgetNote>{table.error ?? (field || table.reading ? t("loading") : t("gone", { column: colId ?? "" }))}</WidgetNote>
      </WidgetShell>
    )
  }

  const label = field.label
  const wrong = typeof next === "string" ? next : null
  // A reference is named by the row it points to, as its list offers it.
  const row = typeof next !== "string" && next.kind === "ref" ? refRows?.rows?.find((o) => o.id === next.value) : undefined
  const named = typeof next === "string" || next.kind === "empty" ? t("blank") : (row?.label ?? cellLine(next, column, labels))

  return (
    <WidgetShell>
      <header className="flex items-center gap-2">
        <p className="flex-1 text-sm text-muted-foreground">{t("scope", { n: total })}</p>
        <SettingsButton />
      </header>

      {field.kind === "readonly" ? (
        <p className="text-sm">{t("readOnly", { column: label })}</p>
      ) : (
        <div className="flex flex-col gap-1">
          <label id="value-label" htmlFor="value" className="text-sm font-medium">
            {t("newValue", { column: label })}
          </label>
          <FieldControl
            // A date half typed is known to its box only: another column has its own.
            key={colId}
            field={field}
            value={current}
            id="value"
            options={refRows?.rows}
            labels={{ none: t("blank"), readOnly: "" }}
            invalid={wrong !== null}
            describedBy="value-error"
            labelledBy="value-label"
            onChange={(v) => {
              setValue(v)
              setConfirming(false)
              setDone(null)
            }}
          />
          {wrong ? (
            <p id="value-error" className="text-xs text-destructive">
              {tForm(wrong)}
            </p>
          ) : null}
        </div>
      )}

      {said ?? (!ready && refRows?.error ? (
        <Alert variant="destructive">
          <AlertDescription>{t("readFailed", { error: refRows.error })}</AlertDescription>
          <Button size="sm" variant="outline" className="mt-2 justify-self-start" onClick={() => setAsked((n) => n + 1)}>
            {t("retry")}
          </Button>
        </Alert>
      ) : null)}

      {made?.left ? (
        <p role="status" className="text-sm">
          {t("left", { n: made.left })}
        </p>
      ) : null}
      {hidden > 0 && field.kind !== "readonly" ? <p className="text-sm text-muted-foreground">{t("hidden", { n: hidden })}</p> : null}
      {made && made.left === undefined ? (
        <div role="status" className="flex flex-wrap items-center gap-2 rounded-lg border p-3 text-sm">
          <span className="flex-1">{t("done", { n: made.n })}</span>
          {made.was ? (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void undo(made, made.was!)}>
              {t("undo")}
            </Button>
          ) : null}
        </div>
      ) : confirming ? (
        <div role="alertdialog" aria-labelledby="confirm" className="flex flex-col gap-2 rounded-lg border p-3">
          <p id="confirm" className="text-sm">
            {t("confirm", { column: label, value: named, n: total, count: number.format(change.length) })}
          </p>
          <div className="flex gap-2">
            <Button size="sm" disabled={busy || !ready || change.length === 0} onClick={() => void apply()}>
              {busy ? t("applying") : t("yes")}
            </Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => setConfirming(false)}>
              {t("cancel")}
            </Button>
          </div>
        </div>
      ) : field.kind !== "readonly" ? (
        <Button className="self-start" disabled={!ready || wrong !== null || change.length === 0} onClick={() => setConfirming(true)}>
          {!ready ? t("loading") : change.length === 0 ? t("nothing") : t("apply", { n: change.length })}
        </Button>
      ) : null}
    </WidgetShell>
  )
}
