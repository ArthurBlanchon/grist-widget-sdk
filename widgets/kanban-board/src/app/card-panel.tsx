import { useEffect, useMemo, useRef, useState, type FormEvent } from "react"

import type { GristColumnInfo, GristRowRecord } from "grist-widget-sdk"

import { fieldOf, fromForm, sameValue, toForm, type FormValue } from "@shared/grist-fields"
import { FieldRow, refKey, useRefOptions, useStoredRows } from "@shared/record-form"
import { fromStored } from "@shared/stored"
import { Button } from "@shared/ui/button"

type Text = (key: PanelKey, vars?: Readonly<Record<string, string | number>>) => string
export type PanelKey =
  | "panelHint"
  | "panelReadOnly"
  | "save"
  | "saving"
  | "cancel"
  | "delete"
  | "deleteAsk"
  | "deleteConfirm"
  | "keep"
  | "none"
  | "readOnlyField"
  | "notNumber"
  | "notInteger"
  | "readFailed"
  | "loading"
  | "close"

/**
 * The selected card's row in a side panel (#167): every column of the table,
 * each edited by its type with the Record editor's form, a formula shown.
 * Grist sends a widget only its mapped columns, so the row is read from the
 * table itself. Mounted per row: a draft is the row's, and goes when the
 * panel closes. A native modal <dialog>: the board behind is inert, Escape
 * closes it, and the focus goes back to the card.
 */
export function CardPanel({
  title,
  rowId,
  tableId,
  columns,
  readOnly,
  fetchRows,
  version,
  onClose,
  onSave,
  onDelete,
  t,
}: {
  title: string
  rowId: number
  tableId: string | null
  /** The table's columns, in Grist's order. */
  columns: readonly GristColumnInfo[]
  readOnly: boolean
  fetchRows: (tableId?: string) => Promise<GristRowRecord[]>
  /** The section's rows: the row is read again when they change. */
  version: unknown
  onClose: () => void
  /** Writes the cells changed; throws when Grist refuses. */
  onSave: (cells: Record<string, unknown>) => Promise<void>
  onDelete: () => Promise<void>
  t: Text
}) {
  const fields = useMemo(() => columns.map((c) => fieldOf(c)), [columns])
  const options = useRefOptions(fetchRows, fields)
  const [error, setError] = useState<string | null>(null)
  const [draft, setDraft] = useState<Record<string, FormValue>>({})
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current
    if (el && !el.open) el.showModal()
    return () => el?.close()
  }, [])
  // Closed by the dialog itself first, so the browser puts the focus back where it was.
  const close = () => {
    dialog.current?.close()
    onClose()
  }
  const stored = useStoredRows(fetchRows, tableId, true, version, (err) =>
    setError(t("readFailed", { error: err instanceof Error ? err.message : String(err) })),
  )
  const row = stored?.rows.get(rowId) ?? null

  const original = useMemo(() => {
    const out: Record<string, FormValue> = {}
    for (const f of fields) out[f.colId] = toForm(f, row ? fromStored(row[f.colId]) : null)
    return out
  }, [fields, row])
  const value = (colId: string) => (colId in draft ? draft[colId]! : original[colId]!)
  const parsed = fields.map((f) => ({ f, p: f.kind === "readonly" ? null : fromForm(f, value(f.colId)) }))
  const changed = parsed.filter(({ f, p }) => p && f.colId in draft && !sameValue(value(f.colId), original[f.colId]!))
  const invalid = parsed.some(({ p }) => p && !p.ok)

  async function act(write: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await write()
      close()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setBusy(false)
    }
  }

  function save(e: FormEvent) {
    e.preventDefault()
    if (readOnly || invalid || !row) return
    if (changed.length === 0) return close()
    const cells: Record<string, unknown> = {}
    for (const { f, p } of changed) if (p?.ok) cells[f.colId] = p.value
    void act(() => onSave(cells))
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="card-panel-title"
      aria-describedby="card-panel-hint"
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return
        e.preventDefault()
        close()
      }}
      className="fixed inset-y-0 right-0 left-auto m-0 h-full max-h-none w-3/4 max-w-sm border-l bg-popover p-0 text-sm text-popover-foreground shadow-lg backdrop:bg-foreground/10"
    >
      <form onSubmit={save} className="flex h-full min-h-0 flex-col" aria-busy={busy}>
        <header className="flex items-start gap-2 border-b p-4">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h2 id="card-panel-title" className="truncate text-base font-medium">
              {title}
            </h2>
            <p id="card-panel-hint" className="text-sm text-muted-foreground">
              {readOnly ? t("panelReadOnly") : t("panelHint")}
            </p>
          </div>
          <Button type="button" size="icon-sm" variant="ghost" aria-label={t("close")} onClick={close}>
            ×
          </Button>
        </header>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
          {row ? null : <p className="text-sm text-muted-foreground">{t("loading")}</p>}
          {(row ? parsed : []).map(({ f, p }) => (
            <FieldRow
              key={f.colId}
              idPrefix="card-field"
              field={f}
              value={value(f.colId)}
              options={f.refTable ? options[refKey(f)] : undefined}
              error={p && !p.ok ? t(p.error) : null}
              onChange={(v) => setDraft((d) => ({ ...d, [f.colId]: v }))}
              labels={{ none: t("none"), readOnly: t("readOnlyField") }}
              disabled={readOnly}
            />
          ))}
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
        </div>
        {readOnly ? null : (
          <footer className="flex flex-wrap items-center gap-2 border-t p-4">
            {asking ? (
              <>
                <p className="w-full text-sm">{t("deleteAsk")}</p>
                <Button type="button" variant="destructive" disabled={busy} onClick={() => void act(onDelete)}>
                  {t("deleteConfirm")}
                </Button>
                <Button type="button" variant="outline" onClick={() => setAsking(false)}>
                  {t("keep")}
                </Button>
              </>
            ) : (
              <>
                <Button type="button" variant="ghost" className="mr-auto text-destructive" onClick={() => setAsking(true)}>
                  {t("delete")}
                </Button>
                <Button type="button" variant="outline" onClick={close}>
                  {t("cancel")}
                </Button>
                <Button type="submit" disabled={busy || invalid || !row}>
                  {busy ? t("saving") : t("save")}
                </Button>
              </>
            )}
          </footer>
        )}
      </form>
    </dialog>
  )
}
