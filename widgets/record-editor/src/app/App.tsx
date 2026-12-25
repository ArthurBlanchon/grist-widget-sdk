import { useEffect, useMemo, useState } from "react"

import { defineGristWidget, type GristColumnInfo, useMessages } from "grist-widget-sdk"

import { LOCALES } from "@shared/i18n"
import { Alert, AlertDescription } from "@shared/ui/alert"
import { Badge } from "@shared/ui/badge"
import { Button } from "@shared/ui/button"

import { FormFieldsSettings, readFormFields, useTableColumns } from "@shared/grist/form-settings"
import { GristField, GristSave } from "@shared/grist/grist-field"
import { SettingsPanel, useSettings } from "@shared/grist/settings"
import { useGristForm, useTableRow } from "@shared/grist/use-grist-form"
import { reportUrl } from "@shared/report-url"
import { WidgetShell } from "@shared/grist/shell"
import { messages } from "./messages"

export const widget = defineGristWidget({
  title: "Record editor",
  description: "Edit the selected row in a form, each field typed by its column, with Save and Cancel; or add a row.",
  reportUrl: reportUrl(),
  languages: LOCALES,
  requiredAccess: "full",
  cells: true,
  // It shows the row selected in another section: unlinked, it would show one row for good.
  requiredLinking: "target",
  // Grist's "Open configuration" opens the Settings view: the form's fields, when Fields maps none.
  hasCustomOptions: true,
  // Unmapped, the form shows every column of the table, as its settings order and hide them.
  columns: [{ name: "Fields", allowMultiple: true, optional: true, title: "Fields of the form (none: every column)" }],
})

const NEW = "new"

export default function App() {
  const w = widget.useGrist()
  const t = useMessages(messages)
  const tableId = w.currentTableId
  // Stable methods (the SDK keeps them across renders), so the effect below runs only when the table changes.
  const { listColumns } = w
  const mapped = w.mappings.Fields
  const mappedIds = useMemo(() => (Array.isArray(mapped) ? mapped : mapped ? [mapped] : []), [mapped])
  // No field mapped: every column of the table, in the settings' order, without the hidden ones.
  const allColumns = mappedIds.length === 0

  const [columns, setColumns] = useState<ReadonlyMap<string, GristColumnInfo> | null>(null)
  // New was pressed while this row (or none) was selected; selecting another row leaves the new row's form.
  const [newFrom, setNewFrom] = useState<number | null | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [savedKey, setSavedKey] = useState<string | null>(null)

  // The table's columns: types, labels, choices, referenced tables.
  useEffect(() => {
    if (!tableId) return
    let live = true
    listColumns(tableId).then(
      (cols) => {
        if (!live) return
        setColumns(new Map(cols.map((c) => [c.colId, c])))
        setError(null)
      },
      (err: unknown) => live && setError(String(err instanceof Error ? err.message : err)),
    )
    return () => {
      live = false
    }
  }, [listColumns, tableId])
  const shown = useMemo(() => (columns ? (allColumns ? [...columns.values()] : mappedIds.map((colId) => columns.get(colId) ?? { colId })) : []), [columns, allColumns, mappedIds])

  const record = w.record
  const adding = newFrom !== undefined && newFrom === (record?.id ?? null)
  const setAdding = (on: boolean) => setNewFrom(on ? (record?.id ?? null) : undefined)
  const key = adding ? NEW : record ? String(record.id) : null

  // The section says neither the columns that aren't mapped nor, before Grist 1.7.12, the names of a list of references.
  const table = useTableRow(record?.id)
  const row = adding ? NEW : table.row
  const form = useGristForm(row, shown, { mapped: !allColumns })
  const readError = error ?? (table.error && t("readFailed", { error: table.error }))

  function cancel() {
    form.cancel()
    if (adding) setAdding(false)
  }

  function saved(id: number) {
    if (!adding) return setSavedKey(String(id))
    setAdding(false)
    void w.setCursorPosition({ rowId: id })
  }

  if (!key) {
    return (
      <WidgetShell className="items-center justify-center text-center">
        <p className="max-w-sm text-sm text-muted-foreground">{t("noRow")}</p>
        <Button onClick={() => setAdding(true)}>{t("new")}</Button>
      </WidgetShell>
    )
  }

  return (
    <WidgetShell bare>
      <form className="flex min-h-0 flex-1 flex-col" aria-busy={form.saving}>
        <header className="flex items-center gap-2 border-b px-4 py-3">
          <h1 className="flex-1 truncate text-base font-medium">{adding ? t("newTitle") : t("title", { id: record!.id })}</h1>
          {form.dirty ? <Badge variant="secondary">{t("unsaved")}</Badge> : savedKey === key ? <Badge variant="outline">{t("saved")}</Badge> : null}
          <Button type="button" size="sm" variant="ghost" onClick={() => setAdding(true)} disabled={adding}>
            {t("new")}
          </Button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
          {readError ? (
            <Alert variant="destructive">
              <AlertDescription>{readError}</AlertDescription>
            </Alert>
          ) : !columns || !row ? (
            <p className="text-sm text-muted-foreground">{t("loading")}</p>
          ) : null}
          {form.columns.map((column) => (
            <GristField key={column.colId} form={form} column={column} />
          ))}
        </div>

        <footer className="flex items-center justify-end gap-2 border-t px-4 py-3">
          <Button type="button" variant="outline" onClick={cancel} disabled={form.saving || (!form.dirty && !adding)}>
            {t("cancel")}
          </Button>
          <GristSave form={form} onSaved={saved} />
        </footer>
      </form>
    </WidgetShell>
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
  const columns = useTableColumns(w.listColumns, w.currentTableId)
  const { locked, error, save } = useSettings(w)
  const mapped = w.mappings.Fields
  const anyMapped = Array.isArray(mapped) ? mapped.length > 0 : Boolean(mapped)

  return (
    <SettingsPanel error={error}>
      {anyMapped ? (
        <p className="text-muted-foreground">{t("formMapped")}</p>
      ) : (
        <FormFieldsSettings columns={columns} fields={readFormFields(w.widgetOptions)} disabled={locked} save={(patch) => void save(patch)} t={t} />
      )}
    </SettingsPanel>
  )
}
