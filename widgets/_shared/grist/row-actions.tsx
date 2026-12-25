/** What a person presses: a button that writes to its row, and one button per choice to filter with. */
import { useState, type ComponentProps } from "react"

import { GristWriteError, normalizeGristChoiceListEntries, useGrist, useMessages } from "grist-widget-sdk"

import { Button } from "@shared/ui/button"

import { kitMessages } from "./kit-messages"
import { cellOf, readAgain, TABLE, useTable, type GristTableRow } from "./table"

/**
 * Writes `set` to the row: values under their columns' ids, or what makes one
 * from the present value, as `add("Urgent")` does. A cell that someone else
 * changed since the row was shown isn't written over; the button says why a
 * write failed.
 */
export function GristButton({ row, set, disabled, children, ...props }: { row: GristTableRow; set: Readonly<Record<string, unknown>> } & Omit<ComponentProps<typeof Button>, "onClick">) {
  const w = useGrist()
  const t = useMessages(kitMessages)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  // A column that isn't there is the widget's mistake: it is said at once, not at the first click.
  for (const column of Object.keys(set)) cellOf(row, column)

  async function write() {
    const table = row[TABLE]
    setBusy(true)
    setFailed(null)
    try {
      const valueOf = (column: string, change: unknown) => {
        if (typeof change !== "function") return change
        // Nothing can be made of a hidden value: the write is refused, and says why.
        return cellOf(row, column).kind === "hidden" ? null : change(row[column])
      }
      const fields = Object.fromEntries(Object.entries(set).map(([column, change]) => [column, valueOf(column, change)]))
      await (table ? w.getTable(table) : w.table).update({ id: row.id, fields }, { seen: row, alert: false })
    } catch (error) {
      setFailed(error instanceof GristWriteError && error.reason === "conflict" ? t("changedAbove") : t("notSaved", { error: error instanceof Error ? error.message : String(error) }))
    } finally {
      // Written, or changed by someone else: Grist tells the widget of neither.
      if (table) readAgain(w, table)
      setBusy(false)
    }
  }

  return (
    <>
      <Button size="sm" {...props} disabled={disabled || busy || w.readOnly} onClick={() => void write()}>
        {children}
      </Button>
      {failed ? (
        <p role="alert" className="basis-full shrink-1000 text-xs text-destructive">
          {failed}
        </p>
      ) : null}
    </>
  )
}

/** A button per choice of a Choice or ChoiceList column, of the widget's table or of `table`: the one pressed is `value`, null when none is. */
export function GristFilter({ column, table, value, onChange }: { column: string; table?: string; value: string | null; onChange: (value: string | null) => void }) {
  const { columns, loading } = useTable(table)
  const info = columns.get(column)
  if (loading) return null
  if (!columns.size) throw new Error('GristFilter reads its column\'s choices, which takes `requiredAccess: "full"`.')
  if (!info || !/^Choice(List)?$/.test(info.type ?? "")) {
    const some = [...columns.values()].filter(({ type }) => type === "Choice" || type === "ChoiceList").map(({ colId }) => colId)
    throw new Error(`GristFilter takes a Choice or ChoiceList column, and "${column}" isn't one. ${table ? `The table "${table}"` : "This table"} has: ${some.join(", ") || "none"}.`)
  }
  return (
    <div role="group" aria-label={info.label?.trim() || column} className="flex flex-wrap gap-1.5">
      {normalizeGristChoiceListEntries(info.widgetOptions).map((choice) => (
        <Button
          key={choice.value}
          size="sm"
          variant={value === choice.value ? "default" : "outline"}
          aria-pressed={value === choice.value}
          onClick={() => onChange(value === choice.value ? null : choice.value)}
        >
          {choice.value}
        </Button>
      ))}
    </div>
  )
}
