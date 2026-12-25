/** A form for a row, for a widget that reads its table with `useTable()`. */
import { useGrist, useMessages, type GristColumnInfo } from "grist-widget-sdk"

import { cn } from "@shared/lib/utils"
import { Button } from "@shared/ui/button"

import { fieldOf } from "./fields"
import { GristField, GristSave } from "./grist-field"
import { kitMessages } from "./kit-messages"
import { cellOf, readAgain, TABLE, useTable, type GristTableRow } from "./table"
import { useGristForm } from "./use-grist-form"

/**
 * A field per id of `columns`, each what its column takes, and a button that
 * saves: without a `row`, it adds one, to the widget's table or to `table`;
 * with one, it changes it. All the columns that aren't formulas when there
 * are no `columns`. Each field says what is wrong with it, what Grist refuses,
 * and shows both values when someone else changed the cell meanwhile.
 */
export function GristForm({
  row: given,
  table,
  columns: asked,
  required,
  submit,
  className,
  onSaved,
}: {
  row?: GristTableRow
  /** To add a row to another table: its id. */
  table?: string
  columns?: readonly string[]
  /** The ones of `columns` that can't be left empty. */
  required?: readonly string[]
  /** The button's name, "Save" without. */
  submit?: string
  /** How the fields are laid out: `sm:grid-cols-2`. */
  className?: string
  onSaved?: (rowId: number) => void
}) {
  const w = useGrist()
  const t = useMessages(kitMessages)
  const other = given ? given[TABLE] : table
  if (given && table && table !== (other ?? w.currentTableId)) throw new Error(`GristForm saves a row in its own table: leave out \`table="${table}"\`, which is for a row to add.`)
  const { rows, columns: there, loading } = useTable(other)
  // The row as it is now: `given` may be the one a person opened a while ago.
  const row = given && (rows.find(({ id }) => id === given.id) ?? given)
  const infoOf = (column: string): GristColumnInfo => {
    if (row) cellOf(row, column)
    const info = there.get(column)
    if (!info) throw new Error(`There is no column "${column}" to fill in${other ? ` in the table "${other}"` : ""}. There are: ${[...there.keys()].join(", ")}.`)
    return info
  }
  if (!loading && !there.size) throw new Error('GristForm reads what its columns take, which takes `requiredAccess: "full"`.')
  const fields = loading ? [] : asked ? asked.map(infoOf) : [...there.values()].filter(({ colId, isFormula }) => !isFormula && (!row || Object.hasOwn(row.cells, colId)))
  for (const column of (!loading && required) || []) {
    const info = infoOf(column)
    if (!fields.includes(info)) throw new Error(`GristForm can't require "${column}": it isn't one of the form's columns.`)
    if (fieldOf(info).kind === "readonly") throw new Error(`GristForm can't require "${column}": it is shown, and nobody can fill it in there.`)
  }
  const form = useGristForm(row ?? "new", fields, { mapped: true, required, table: other, another: true })
  return (
    <form className="flex w-full shrink-0 flex-col gap-3">
      <div className={cn("grid gap-3", className)}>
        {form.columns.map((column) => (
          <GristField key={column.colId} form={form} column={column} />
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {form.dirty ? (
          <Button type="button" variant="ghost" onClick={form.cancel}>
            {t("cancel")}
          </Button>
        ) : null}
        <GristSave
          form={form}
          onSaved={(rowId) => {
            if (other) readAgain(w, other)
            onSaved?.(rowId)
          }}
        >
          {submit}
        </GristSave>
      </div>
    </form>
  )
}
