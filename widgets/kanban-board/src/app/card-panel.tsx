import { useMemo, useState, type FormEvent } from "react"

import type { GristColumnInfo, GristRowRecord } from "grist-widget-sdk"

import { fieldOf, fromForm, sameValue, toForm, type FormValue } from "@shared/grist-fields"
import { FieldRow, refKey, useRefOptions, useStoredRows } from "@shared/record-form"
import { Button } from "@shared/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@shared/ui/sheet"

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

/**
 * The selected card's row in a side panel (#167): every column of the table,
 * each edited by its type with the Record editor's form, a formula shown.
 * Mounted per row: a draft is the row's, and goes when the panel closes.
 */
export function CardPanel({
  title,
  record,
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
  record: Record<string, unknown> & { id: number }
  tableId: string | null
  /** The table's columns, in Grist's order. */
  columns: readonly GristColumnInfo[]
  readOnly: boolean
  fetchRows: (tableId?: string) => Promise<GristRowRecord[]>
  /** The section's rows: the stored references are read again when they change. */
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
  const hasRef = fields.some((f) => f.kind === "ref")
  const stored = useStoredRows(fetchRows, tableId, hasRef, version, (err) =>
    setError(t("readFailed", { error: err instanceof Error ? err.message : String(err) })),
  )

  const original = useMemo(() => {
    const out: Record<string, FormValue> = {}
    const ids = stored?.rows.get(record.id) ?? null
    for (const f of fields) out[f.colId] = toForm(f, f.kind === "ref" ? (ids ? ids[f.colId] : null) : record[f.colId])
    return out
  }, [fields, record, stored])
  const value = (colId: string) => (colId in draft ? draft[colId]! : original[colId]!)
  const parsed = fields.map((f) => ({ f, p: f.kind === "readonly" ? null : fromForm(f, value(f.colId)) }))
  const changed = parsed.filter(({ f, p }) => p && f.colId in draft && !sameValue(value(f.colId), original[f.colId]!))
  const invalid = parsed.some(({ p }) => p && !p.ok)

  async function act(write: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await write()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setBusy(false)
    }
  }

  function save(e: FormEvent) {
    e.preventDefault()
    if (readOnly || invalid) return
    if (changed.length === 0) return onClose()
    const cells: Record<string, unknown> = {}
    for (const { f, p } of changed) if (p?.ok) cells[f.colId] = p.value
    void act(() => onSave(cells))
  }

  return (
    <Sheet open onOpenChange={(open) => (open ? undefined : onClose())}>
      <SheetContent className="gap-0">
        <form onSubmit={save} className="flex min-h-0 flex-1 flex-col" aria-busy={busy}>
          <SheetHeader className="border-b pr-12">
            <SheetTitle className="truncate">{title}</SheetTitle>
            <SheetDescription>{readOnly ? t("panelReadOnly") : t("panelHint")}</SheetDescription>
          </SheetHeader>
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
            {parsed.map(({ f, p }) => (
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
            <SheetFooter className="flex-row flex-wrap items-center border-t">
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
                  <Button type="button" variant="outline" onClick={onClose}>
                    {t("cancel")}
                  </Button>
                  <Button type="submit" disabled={busy || invalid}>
                    {busy ? t("saving") : t("save")}
                  </Button>
                </>
              )}
            </SheetFooter>
          )}
        </form>
      </SheetContent>
    </Sheet>
  )
}
