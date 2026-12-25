/** Rows as a table, for a widget that reads its own with `useTable()`. */
import type { ReactNode } from "react"

import { useMessages } from "grist-widget-sdk"

import { cn } from "@shared/lib/utils"

import { kitMessages } from "./kit-messages"
import { useFirstRows } from "./page"
import { OpenRow } from "./row-card"
import { WidgetNote } from "./shell"
import { columnOf, labelOf, type GristTableRow } from "./table"
import { GristValue } from "./value"

/**
 * A line per row, a column per id of `columns`, under its label in Grist; all
 * the widget's columns when there are none. `onOpen` puts a button at the end
 * of each line, and a click elsewhere in it does the same. `children` draws
 * what else goes there, as a `GristButton`.
 */
export function GristTable({ rows, columns, empty, onOpen, children }: { rows: readonly GristTableRow[]; columns?: readonly string[]; empty?: ReactNode; onOpen?: (row: GristTableRow) => void; children?: (row: GristTableRow) => ReactNode }) {
  const t = useMessages(kitMessages)
  const [first, more] = useFirstRows(rows)
  if (!rows[0]) return <WidgetNote>{empty ?? t("noRows")}</WidgetNote>
  const model = rows[0]
  const shown = columns ?? Object.keys(model.cells)
  const isNumber = (column: string) => /^(Numeric|Int)$/.test(columnOf(model, column).type ?? "")
  return (
    <>
      <div className="shrink-0 overflow-x-auto rounded-lg border bg-card text-card-foreground">
        <table className="w-full">
          <thead className="border-b bg-muted/50 text-left text-xs text-muted-foreground">
            <tr>
              {shown.map((column) => (
                <th key={column} scope="col" className={cn("px-3 py-2 font-medium whitespace-nowrap", isNumber(column) && "text-right")}>
                  {labelOf(model, column)}
                </th>
              ))}
              {onOpen || children ? <td /> : null}
            </tr>
          </thead>
          <tbody className="divide-y">
            {first.map((row) => (
              <tr
                key={row.id}
                className={onOpen && "cursor-pointer hover:bg-muted/50"}
                // The button at its end is the keyboard's way to the same; what else can be pressed in the line keeps its own click.
                onClick={onOpen && ((event) => (event.target as Element).closest("a, button, input, select, textarea, label") ?? onOpen(row))}
              >
                {shown.map((column) => (
                  <td key={column} className={cn("px-3 py-2 [&_span]:wrap-break-word", isNumber(column) && "text-right tabular-nums")}>
                    <GristValue row={row} column={column} />
                  </td>
                ))}
                {onOpen || children ? (
                  <td className="px-3 py-1">
                    <div className="flex items-center justify-end gap-2">
                      {children?.(row)}
                      {onOpen ? <OpenRow row={row} title={shown[0]!} onOpen={onOpen} /> : null}
                    </div>
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {more}
    </>
  )
}
