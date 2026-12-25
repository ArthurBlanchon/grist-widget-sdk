/** A row as a card, and what a card and the side panel share. */
import type { ReactNode } from "react"

import { useMessages } from "grist-widget-sdk"
import { ChevronRightIcon } from "lucide-react"

import { Button } from "@shared/ui/button"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@shared/ui/card"

import { kitMessages } from "./kit-messages"
import { labelOf, shown, type GristTableRow } from "./table"
import { GristValue } from "./value"

/**
 * A row as a card: the column that names it, then the others, each beside its
 * label (all the widget's columns when there are no `columns`), then
 * `children`, as a `GristButton`. `onOpen` puts a button in its corner.
 */
export function GristCard({ row, title, columns, onOpen, children }: { row: GristTableRow; title: string; columns?: readonly string[]; onOpen?: (row: GristTableRow) => void; children?: ReactNode }) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="wrap-anywhere">
          <GristValue row={row} column={title} />
        </CardTitle>
        {onOpen ? (
          <CardAction>
            <OpenRow row={row} title={title} onOpen={onOpen} />
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-3">
        <RowValues row={row} columns={columns ?? othersThan(title, row)} />
        {children ? <div className="mt-auto flex flex-wrap items-center gap-2">{children}</div> : null}
      </CardContent>
    </Card>
  )
}

export const othersThan = (title: string, row: GristTableRow) => Object.keys(row.cells).filter((column) => column !== title)

/** The row's cells, each beside its column's label. */
export function RowValues({ row, columns }: { row: GristTableRow; columns: readonly string[] }) {
  if (!columns.length) return null
  return (
    <dl className="flex flex-col gap-1.5">
      {columns.map((column) => (
        <div key={column} className="flex gap-3">
          <dt className="w-2/5 shrink-0 text-muted-foreground">{labelOf(row, column)}</dt>
          <dd className="min-w-0 flex-1">
            <GristValue row={row} column={column} />
          </dd>
        </div>
      ))}
    </dl>
  )
}

export function OpenRow({ row, title, onOpen }: { row: GristTableRow; title: string; onOpen: (row: GristTableRow) => void }) {
  const t = useMessages(kitMessages)
  return (
    <Button size="icon-sm" variant="ghost" aria-label={t("openRow", { name: shown(row, title) })} onClick={() => onOpen(row)}>
      <ChevronRightIcon />
    </Button>
  )
}
