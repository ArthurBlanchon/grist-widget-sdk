import { useState } from "react"

import { gristErrorText, httpUrl, useGrist, useMessages, type GristColumnInfo } from "grist-widget-sdk"

import { GristField, GristSave } from "@shared/grist/grist-field"
import type { TableColumns } from "@shared/grist/form-settings"
import { useGristForm, useTableRow, type GristForm } from "@shared/grist/use-grist-form"
import { Button } from "@shared/ui/button"
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@shared/ui/sheet"
import { ExternalLinkIcon, Trash2Icon, XIcon } from "lucide-react"

import { isHyperlink, linkOf } from "@shared/links"

import { formMessages } from "./form-messages"

type Text = (key: RecordSheetKey, vars?: Readonly<Record<string, string | number>>) => string
/** The words only the widget can write, about what its rows are (a card, a task); the sheet says the others itself (form-messages.ts). */
export type RecordSheetKey = "panelHint" | "panelReadOnly" | "panelGone" | "deleteAsk" | "deleteConfirm" | "readFailed"

/**
 * A row in a side panel (the Kanban board's card, the Gantt chart's task),
 * in the catalog's form (use-grist-form.ts), a link offered to open. Grist
 * sends a widget only its mapped columns, so the row is read from the table
 * itself. Mounted per row: what was typed goes when the panel closes.
 * shadcn's Sheet: the widget behind is inert, Escape closes it, and the
 * focus goes back to what opened it.
 */
export function RecordSheet({
  title: called,
  rowId,
  columns: { columns, error: noColumns },
  onClose,
  onDelete,
  t,
}: {
  title: string
  rowId: number
  /** The table's columns (`useTableColumns`): the settings say which the form shows. */
  columns: TableColumns
  onClose: () => void
  onDelete: (title: string) => Promise<unknown>
  t: Text
}) {
  const { readOnly } = useGrist()
  const g = useMessages(formMessages)
  // As it was called when it opened: the section may not show the row any more.
  const [title] = useState(called)
  const { row, gone, error: unread } = useTableRow(rowId)
  const form = useGristForm(row, [...columns.values()])
  const [error, setError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [asking, setAsking] = useState(false)
  const said = error ?? (unread ? t("readFailed", { error: unread }) : gone ? t("panelGone") : noColumns)

  async function remove() {
    setDeleting(true)
    setError(null)
    try {
      await onDelete(title)
      onClose()
    } catch (err) {
      setError(gristErrorText(err))
      setDeleting(false)
    }
  }

  return (
    <Sheet open onOpenChange={(open) => (open ? undefined : onClose())}>
      <SheetContent showCloseButton={false} className="gap-0 sm:max-w-md">
        <form className="flex min-h-0 flex-1 flex-col" aria-busy={form.saving || deleting}>
          <SheetHeader className="border-b pr-12">
            <SheetTitle className="truncate">{title}</SheetTitle>
            {gone ? null : <SheetDescription>{readOnly ? t("panelReadOnly") : t("panelHint")}</SheetDescription>}
          </SheetHeader>
          <SheetClose render={<Button type="button" size="icon-sm" variant="ghost" className="absolute top-3 right-3" aria-label={g("close")} />}>
            <XIcon />
          </SheetClose>
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
            {said || (row && columns.size) ? null : <p className="text-sm text-muted-foreground">{g("loading")}</p>}
            {form.columns.map((column) => (
              <div key={column.colId} className="flex flex-col gap-1">
                <GristField form={form} column={column} />
                <OpenLink form={form} column={column} />
              </div>
            ))}
            {said ? (
              <p role="alert" className="text-sm text-destructive">
                {said}
              </p>
            ) : null}
          </div>
          {readOnly || gone ? null : (
            <SheetFooter className="flex-row flex-wrap items-center border-t">
              {asking ? (
                <>
                  <p className="w-full text-sm">{t("deleteAsk")}</p>
                  <Button type="button" variant="destructive" disabled={deleting} onClick={() => void remove()}>
                    <Trash2Icon />
                    {t("deleteConfirm")}
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setAsking(false)}>
                    {g("keep")}
                  </Button>
                </>
              ) : (
                <>
                  <Button type="button" variant="ghost" className="mr-auto text-destructive" onClick={() => setAsking(true)}>
                    <Trash2Icon />
                    {g("delete")}
                  </Button>
                  <Button type="button" variant="outline" onClick={onClose}>
                    {g("cancel")}
                  </Button>
                  <GristSave form={form} onSaved={onClose} />
                </>
              )}
            </SheetFooter>
          )}
        </form>
      </SheetContent>
    </Sheet>
  )
}

/** Under a field that holds a link, or a text Grist shows as one: the link to open. */
function OpenLink({ form, column }: { form: GristForm; column: GristColumnInfo }) {
  const g = useMessages(formMessages)
  const state = form.field(column.colId)
  if (!state || state.is === "hidden" || !["text", "longText", "readonly"].includes(state.field.kind)) return null
  const link = linkOf(state.is === "edited" ? state.value : state.text, isHyperlink(column))
  if (!link) return null
  return (
    <a
      href={httpUrl(link.url)}
      target="_blank"
      rel="noopener noreferrer"
      title={link.url}
      className="flex min-h-[24px] items-center gap-1 self-start text-xs text-primary underline underline-offset-2"
    >
      <ExternalLinkIcon aria-hidden="true" className="size-3.5" />
      {g("openLink")}
      <span className="sr-only">: {state.field.label}</span>
    </a>
  )
}
