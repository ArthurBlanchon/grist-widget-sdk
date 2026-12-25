/** A widget's page, and its rows one under another, for a widget that reads its table with `useTable()`. */
import { useState, type ReactNode } from "react"

import { useMessages } from "grist-widget-sdk"

import { Button } from "@shared/ui/button"

import { kitMessages } from "./kit-messages"
import { WidgetNote, WidgetShell } from "./shell"
import { useReading, useTable } from "./table"

/** The page: its title, what goes beside it, and its content, which scrolls. It says so while the table is read. */
export function GristPage({ title, aside, children }: { title?: ReactNode; aside?: ReactNode; children?: ReactNode }) {
  const t = useMessages(kitMessages)
  const { loading } = useTable()
  return (
    <WidgetShell bare className="text-sm">
      {title || aside ? (
        <header className="flex flex-wrap items-center gap-2 px-3 pt-3">
          <h1 className="min-w-0 flex-1 text-base font-medium wrap-anywhere">{title}</h1>
          {aside}
        </header>
      ) : null}
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">{loading ? <WidgetNote>{t("loading")}</WidgetNote> : children}</div>
    </WidgetShell>
  )
}

/** Rows drawn at a time: a table of ten thousand opens as fast as one of ten. */
const SHOWN = 100

/** The first rows, and the button that shows more of them; null when they are all there. */
export function useFirstRows<Row>(rows: readonly Row[]): [readonly Row[], ReactNode] {
  const t = useMessages(kitMessages)
  const [listed, setListed] = useState(SHOWN)
  const left = rows.length - listed
  const more =
    left > 0 ? (
      <Button size="sm" variant="outline" className="shrink-0 self-start" onClick={() => setListed(listed + SHOWN)}>
        {t("showMore", { n: Math.min(SHOWN, left), left })}
      </Button>
    ) : null
  return [rows.slice(0, listed), more]
}

/** In place of rows, when there are none: that they are being read, or `empty`. */
export function NoRows({ empty }: { empty?: ReactNode }) {
  const t = useMessages(kitMessages)
  return <WidgetNote>{useReading() ? t("loading") : (empty ?? t("noRows"))}</WidgetNote>
}

/** One block per row, its content laid out in a line that wraps. */
export function GristList<Row extends { readonly id: number }>({ rows, empty, children }: { rows: readonly Row[]; empty?: ReactNode; children: (row: Row) => ReactNode }) {
  const [first, more] = useFirstRows(rows)
  if (!rows.length) return <NoRows empty={empty} />
  return (
    <>
      <ul className="shrink-0 divide-y rounded-lg border bg-card text-card-foreground">
        {first.map((row) => (
          <li key={row.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-3 py-2">
            {children(row)}
          </li>
        ))}
      </ul>
      {more}
    </>
  )
}
