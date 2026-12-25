import { useEffect, useId, useState } from "react"

import { useMessages, type GristColumnInfo } from "grist-widget-sdk"

import { SettingsSection } from "@shared/grist/settings"
import { Button } from "@shared/ui/button"
import { Switch } from "@shared/ui/switch"
import { ArrowDownIcon, ArrowUpIcon } from "lucide-react"

import { messages } from "./messages"

/**
 * A row's form (form.tsx, record-sheet.tsx) as the widget's settings set it, the same
 * in every widget that has one: the fields' order (`formOrder`), and the ones
 * hidden from it (`formHidden`), to fill in (`formRequired`) or only shown
 * (`formReadOnly`), each a list of column ids in the widget's options, saved
 * for everyone. Hidden wins over the others, and read-only over required.
 */
export type FormFields = { order: string[]; hidden: string[]; required: string[]; readOnly: string[] }

/** The words only the widget can write, about what its form is; the section says the others itself (messages.ts). */
export type FormFieldsKey = "formTitle" | "formHint" | "showField"

const strings = (saved: unknown): string[] => (Array.isArray(saved) ? saved.filter((c): c is string => typeof c === "string") : [])

export function readFormFields(options: Record<string, unknown> | null): FormFields {
  return { order: strings(options?.formOrder), hidden: strings(options?.formHidden), required: strings(options?.formRequired), readOnly: strings(options?.formReadOnly) }
}

/** The table's columns as the form lists them: the saved order first, then the others in the table's order. */
export function formOrder(colIds: readonly string[], order: readonly string[]): string[] {
  return [...new Set([...order.filter((c) => colIds.includes(c)), ...colIds])]
}

/** The columns the form shows, in its order. */
export function formColumns(columns: ReadonlyMap<string, GristColumnInfo>, fields: FormFields): GristColumnInfo[] {
  return formOrder([...columns.keys()], fields.order)
    .filter((colId) => !fields.hidden.includes(colId))
    .map((colId) => columns.get(colId)!)
}

/** `colId` moved one place up (-1) or down (1). */
export function moveField(order: readonly string[], colId: string, delta: -1 | 1): string[] {
  const from = order.indexOf(colId)
  const to = from + delta
  if (from < 0 || to < 0 || to >= order.length) return [...order]
  const next = [...order]
  next.splice(from, 1)
  next.splice(to, 0, colId)
  return next
}

/** The table's columns by id: their types, names and options, read once and again when `version` changes. */
export function useTableColumns(
  listColumns: (tableId: string) => Promise<GristColumnInfo[]>,
  tableId: string | null | undefined,
  version: unknown = 0,
): ReadonlyMap<string, GristColumnInfo> {
  const [read, setRead] = useState<{ tableId: string; columns: ReadonlyMap<string, GristColumnInfo> } | null>(null)
  useEffect(() => {
    if (!tableId) return
    let live = true
    listColumns(tableId).then(
      (cols) => live && setRead({ tableId, columns: new Map(cols.map((c) => [c.colId, c])) }),
      // A read that fails keeps the columns already read: another table's never show.
      () => undefined,
    )
    return () => {
      live = false
    }
  }, [listColumns, tableId, version])
  return read && read.tableId === tableId ? read.columns : NO_COLUMNS
}

const NO_COLUMNS: ReadonlyMap<string, GristColumnInfo> = new Map()

/**
 * The settings' section for the form: each of the table's columns, shown or
 * hidden, moved up or down. `save` patches the widget's options.
 */
export function FormFieldsSettings({
  columns,
  fields,
  disabled,
  save,
  t,
}: {
  columns: ReadonlyMap<string, GristColumnInfo>
  fields: FormFields
  disabled: boolean
  save: (patch: Partial<Record<"formOrder" | "formHidden", string[]>>) => void
  t: (key: FormFieldsKey, vars?: Readonly<Record<string, string | number>>) => string
}) {
  const order = formOrder([...columns.keys()], fields.order)
  const id = useId()
  const g = useMessages(messages)
  return (
    <SettingsSection title={t("formTitle")} hint={t("formHint")} hintId={`${id}-form-hint`}>
      <ul className="flex flex-col gap-1">
        {order.map((colId, index) => {
          const name = columns.get(colId)?.label?.trim() || colId
          const shown = !fields.hidden.includes(colId)
          return (
            <li key={colId} className="flex items-center gap-2 rounded-lg border px-2 py-1">
              <span className={`${shown ? "" : "text-muted-foreground "}flex-1 truncate`}>{name}</span>
              <Switch
                aria-label={t("showField", { name })}
                aria-describedby={`${id}-form-hint`}
                checked={shown}
                disabled={disabled}
                onCheckedChange={(on) => save({ formHidden: on ? fields.hidden.filter((c) => c !== colId) : [...fields.hidden, colId] })}
              />
              <Button size="icon-xs" variant="ghost" aria-label={g("fieldUp", { name })} disabled={disabled || index === 0} onClick={() => save({ formOrder: moveField(order, colId, -1) })}>
                <ArrowUpIcon aria-hidden="true" />
              </Button>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={g("fieldDown", { name })}
                disabled={disabled || index === order.length - 1}
                onClick={() => save({ formOrder: moveField(order, colId, 1) })}
              >
                <ArrowDownIcon aria-hidden="true" />
              </Button>
            </li>
          )
        })}
      </ul>
    </SettingsSection>
  )
}
