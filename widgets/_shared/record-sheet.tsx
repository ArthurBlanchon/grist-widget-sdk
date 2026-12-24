import { useMemo, useState, type FormEvent } from "react"

import { httpUrl, useWidgetLanguage, type GristColumnInfo, type GristRowRecord } from "grist-widget-sdk"

import { fieldOf, fromForm, sameValue, toForm, type FormValue } from "@shared/grist-fields"
import { FieldRow, refKey, shownFor, useBusyFields, useRefOptions, useStoredRows } from "@shared/record-form"
import { Button } from "@shared/ui/button"
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@shared/ui/sheet"
import { CheckIcon, ExternalLinkIcon, Trash2Icon, XIcon } from "lucide-react"

import { isHyperlink, linkOf } from "@shared/links"

type Text = (key: RecordSheetKey, vars?: Readonly<Record<string, string | number>>) => string
/** The words the sheet shows: each widget writes its own (a card, a task). */
export type RecordSheetKey =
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
  | "openLink"

/**
 * A row in a side panel (the Kanban board's card, the Gantt chart's task):
 * the table's columns the widget's settings don't hide (form-fields.tsx), in
 * their order, each edited by its type with the Record editor's form, a
 * formula shown, a link offered to open. Grist sends a widget only its
 * mapped columns, so the row is read from the table itself. Mounted per
 * row: a draft is the row's, and goes when the panel closes. shadcn's Sheet:
 * the widget behind is inert, Escape closes it, and the focus goes back to
 * what opened it.
 */
export function RecordSheet({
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
  idPrefix = "record-field",
}: {
  title: string
  rowId: number
  tableId: string | null
  /** The columns the form shows, in its order. */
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
  /** The fields' ids start with it. */
  idPrefix?: string
}) {
  const fields = useMemo(() => columns.map((c) => fieldOf(c)), [columns])
  const hyperlinks = useMemo(() => new Set(columns.filter(isHyperlink).map((c) => c.colId)), [columns])
  const options = useRefOptions(fetchRows, fields)
  const locale = useWidgetLanguage()
  const [error, setError] = useState<string | null>(null)
  const [draft, setDraft] = useState<Record<string, FormValue>>({})
  const [busy, setBusy] = useState(false)
  const [busyFields, markBusy] = useBusyFields()
  const uploading = busyFields.size > 0
  const [asking, setAsking] = useState(false)
  const close = onClose
  const stored = useStoredRows(fetchRows, tableId, true, version, (err) =>
    setError(t("readFailed", { error: err instanceof Error ? err.message : String(err) })),
  )
  const row = stored?.rows.get(rowId) ?? null

  const original = useMemo(() => {
    const out: Record<string, FormValue> = {}
    for (const f of fields) out[f.colId] = toForm(f, row ? row[f.colId] : null, shownFor(f, options, locale, true))
    return out
  }, [fields, row, options, locale])
  const value = (colId: string) => (colId in draft ? draft[colId]! : original[colId]!)
  const parsed = fields.map((f) => ({ f, p: f.kind === "readonly" ? null : fromForm(f, value(f.colId)) }))
  const changed = parsed.filter(({ f, p }) => p && f.colId in draft && !sameValue(value(f.colId), original[f.colId]!))
  // Only an edit can be wrong: text Grist holds in a number column, left as it is, never blocks Save.
  const wrong = new Set(changed.filter(({ p }) => p && !p.ok).map(({ f }) => f.colId))
  const invalid = wrong.size > 0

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
    if (readOnly || invalid || !row || uploading) return
    if (changed.length === 0) return close()
    const cells: Record<string, unknown> = {}
    for (const { f, p } of changed) if (p?.ok) cells[f.colId] = p.value
    void act(() => onSave(cells))
  }

  return (
    <Sheet open onOpenChange={(open) => (open ? undefined : close())}>
      <SheetContent showCloseButton={false} className="gap-0 sm:max-w-md">
        <form onSubmit={save} className="flex min-h-0 flex-1 flex-col" aria-busy={busy}>
          <SheetHeader className="border-b pr-12">
            <SheetTitle className="truncate">{title}</SheetTitle>
            <SheetDescription>{readOnly ? t("panelReadOnly") : t("panelHint")}</SheetDescription>
          </SheetHeader>
          <SheetClose render={<Button type="button" size="icon-sm" variant="ghost" className="absolute top-3 right-3" aria-label={t("close")} />}>
            <XIcon />
          </SheetClose>
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
            {row ? null : <p className="text-sm text-muted-foreground">{t("loading")}</p>}
            {(row ? parsed : []).map(({ f, p }) => {
              const link = f.kind === "text" || f.kind === "longText" || f.kind === "readonly" ? linkOf(value(f.colId), hyperlinks.has(f.colId)) : null
              return (
                <div key={f.colId} className="flex flex-col gap-1">
                  <FieldRow
                    idPrefix={idPrefix}
                    field={f}
                    value={value(f.colId)}
                    options={f.refTable ? options[refKey(f)] : undefined}
                    error={p && !p.ok && wrong.has(f.colId) ? t(p.error) : null}
                    onChange={(v) => setDraft((d) => ({ ...d, [f.colId]: v }))}
                    labels={{ none: t("none"), readOnly: t("readOnlyField") }}
                    disabled={readOnly}
                    onBusy={(on) => markBusy(f.colId, on)}
                  />
                  {link ? (
                    <a
                      href={httpUrl(link.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={link.url}
                      className="flex items-center gap-1 self-start text-xs text-primary underline underline-offset-2"
                    >
                      <ExternalLinkIcon aria-hidden="true" className="size-3.5" />
                      {t("openLink")}
                      <span className="sr-only">: {f.label}</span>
                    </a>
                  ) : null}
                </div>
              )
            })}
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
                    <Trash2Icon />
                    {t("deleteConfirm")}
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setAsking(false)}>
                    {t("keep")}
                  </Button>
                </>
              ) : (
                <>
                  <Button type="button" variant="ghost" className="mr-auto text-destructive" onClick={() => setAsking(true)}>
                    <Trash2Icon />
                    {t("delete")}
                  </Button>
                  <Button type="button" variant="outline" onClick={close}>
                    {t("cancel")}
                  </Button>
                  <Button type="submit" disabled={busy || invalid || !row || uploading}>
                    <CheckIcon />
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
