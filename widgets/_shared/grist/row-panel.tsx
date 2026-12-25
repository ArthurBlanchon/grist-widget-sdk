/** A row in a panel at the widget's side. */
import type { ReactNode } from "react"

import { useMessages } from "grist-widget-sdk"
import { XIcon } from "lucide-react"

import { Button } from "@shared/ui/button"
import { Sheet, SheetClose, SheetContent, SheetHeader, SheetTitle } from "@shared/ui/sheet"

import { kitMessages } from "./kit-messages"
import { othersThan, RowValues } from "./row-card"
import { TABLE, useTable, type GristTableRow } from "./table"
import { GristValue } from "./value"

/**
 * The row to look at, over the widget; closed when `row` is null. It follows
 * its row: `row` may be the one a person clicked a while ago, and `children`
 * is given it as it is now.
 */
export function GristPanel({ row: opened, title, columns, onClose, children }: { row: GristTableRow | null; title: string; columns?: readonly string[]; onClose: () => void; children?: (row: GristTableRow) => ReactNode }) {
  const t = useMessages(kitMessages)
  const { rows } = useTable(opened?.[TABLE])
  if (!opened) return null
  // One that a filter of Grist leaves out since stays as it was.
  const row = rows.find(({ id }) => id === opened.id) ?? opened
  return (
    <Sheet open onOpenChange={(open) => (open ? undefined : onClose())}>
      <SheetContent showCloseButton={false} className="gap-0">
        <SheetHeader className="border-b pr-12">
          <SheetTitle className="wrap-anywhere">
            <GristValue row={row} column={title} />
          </SheetTitle>
        </SheetHeader>
        <SheetClose render={<Button size="icon-sm" variant="ghost" className="absolute top-3 right-3" aria-label={t("close")} />}>
          <XIcon />
        </SheetClose>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
          <RowValues row={row} columns={columns ?? othersThan(title, row)} />
          {children ? <div className="flex flex-wrap items-center gap-2">{children(row)}</div> : null}
        </div>
      </SheetContent>
    </Sheet>
  )
}
