import { useEffect, useMemo, useState } from "react"

import { defineGristWidget, useMessages } from "grist-widget-sdk"

import { LOCALES } from "@shared/i18n"
import { Alert, AlertDescription } from "@shared/ui/alert"
import { Badge } from "@shared/ui/badge"
import { Button } from "@shared/ui/button"

import { useTableColumns } from "@shared/grist/form-settings"
import { GristField, GristSave } from "@shared/grist/grist-field"
import { defineSettings, formFields } from "@shared/grist/settings"
import { SettingsButton, settingsView } from "@shared/grist/settings-view"
import { useGristForm, useTableRow } from "@shared/grist/use-grist-form"
import { reportUrl } from "@shared/report-url"
import { WidgetShell } from "@shared/grist/shell"
import { useFirstOfSeveral } from "@shared/grist/several"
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

const NEW = "new"

export default function App() {
  const w = useFirstOfSeveral(widget.useGrist())
  const t = useMessages(messages)
  const tableId = w.currentTableId
  const mapped = w.mappings.Fields
  const mappedIds = useMemo(() => (Array.isArray(mapped) ? mapped : mapped ? [mapped] : []), [mapped])
  // No field mapped: every column of the table, in the settings' order, without the hidden ones.
  const allColumns = mappedIds.length === 0

  // Their types, labels, choices, referenced tables.
  const { columns, error: noColumns } = useTableColumns(w.listColumns, tableId)
  // The form's row while `from` (or none) stays selected: the one New begins, then the one it added. `apart`: the section doesn't show it.
  const [own, setOwn] = useState<{ row: typeof NEW | number; from: number | null; apart?: boolean } | null>(null)
  const [savedKey, setSavedKey] = useState<string | null>(null)

  const shown = useMemo(() => (columns.size ? (allColumns ? [...columns.values()] : mappedIds.map((colId) => columns.get(colId) ?? { colId })) : []), [columns, allColumns, mappedIds])

  const selected = w.record?.id ?? null
  const mine = own && own.from === selected ? own.row : null
  if (typeof own?.row === "number" && mine === null) setOwn(null)
  const adding = mine === NEW
  const added = adding ? null : mine
  const rowId = adding ? null : (added ?? selected)
  const key = adding ? NEW : rowId === null ? null : String(rowId)

  // Grist's own card fills in what links a new row to the selection beside it, a client for example, and doesn't tell a
  // widget which one that is. The row added is selected once the section shows it, at once or later: `records` says when to look.
  const { fetchRows, records, setCursorPosition } = w
  useEffect(() => {
    if (added === null) return
    let live = true
    void fetchRows().then((rows) => {
      if (!live) return
      if (rows.some(({ id }) => id === added)) void setCursorPosition({ rowId: added })
      else setOwn((was) => was && { ...was, apart: true })
    })
    return () => {
      live = false
    }
  }, [added, fetchRows, records, setCursorPosition])

  // The section says neither the columns that aren't mapped nor, before Grist 1.7.12, the names of a list of references.
  const table = useTableRow(rowId)
  const row = adding ? NEW : table.row
  const form = useGristForm(row, shown, { mapped: !allColumns })
  const readError = table.error ? t("readFailed", { error: table.error }) : noColumns

  const begin = () => setOwn({ row: NEW, from: selected })

  function cancel() {
    form.cancel()
    if (adding) setOwn(null)
  }

  function saved(id: number) {
    if (adding) setOwn({ row: id, from: selected })
    else setSavedKey(String(id))
  }

  if (!key) {
    return (
      <WidgetShell className="items-center justify-center text-center">
        <p className="max-w-sm text-sm text-muted-foreground">{t("noRow")}</p>
        <div className="flex items-center gap-2">
          <Button onClick={begin}>{t("new")}</Button>
          <SettingsButton />
        </div>
      </WidgetShell>
    )
  }

  return (
    <WidgetShell bare>
      <form className="flex min-h-0 flex-1 flex-col" aria-busy={form.saving}>
        <header className="flex items-center gap-2 border-b px-4 py-3">
          <h1 className="flex-1 truncate text-base font-medium">{adding ? t("newTitle") : t("title", { id: key })}</h1>
          {form.dirty ? <Badge variant="secondary">{t("unsaved")}</Badge> : savedKey === key ? <Badge variant="outline">{t("saved")}</Badge> : null}
          <Button type="button" size="sm" variant="ghost" onClick={begin} disabled={adding}>
            {t("new")}
          </Button>
          <SettingsButton />
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
          {own?.apart ? (
            <Alert>
              <AlertDescription>{t("addedApart")}</AlertDescription>
            </Alert>
          ) : null}
          {readError ? (
            <Alert variant="destructive">
              <AlertDescription>{readError}</AlertDescription>
            </Alert>
          ) : !columns.size || (!row && !own?.apart) ? (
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

export const settings = defineSettings(messages, {
  form: formFields({ label: "formTitle", hint: "formHint", mapped: "Fields", mappedHint: "formMapped" }),
})

export const Settings = settingsView(settings)
