/** A widget's page, and its rows one under another, for a widget that reads its table with `useTable()`. */
import { useState, type ReactNode } from "react"

import { useMessages } from "grist-widget-sdk"

import { Button } from "@shared/ui/button"

import { kitMessages } from "./kit-messages"
import { WidgetNote, WidgetShell } from "./shell"
import { useTable } from "./table"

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

/** One block per row, its content laid out in a line that wraps. */
export function GristList<Row extends { readonly id: number }>({ rows, empty, children }: { rows: readonly Row[]; empty?: ReactNode; children: (row: Row) => ReactNode }) {
  const t = useMessages(kitMessages)
  const [listed, setListed] = useState(SHOWN)
  if (!rows.length) return <WidgetNote>{empty ?? t("noRows")}</WidgetNote>
  const left = rows.length - listed
  return (
    <>
      <ul className="divide-y rounded-lg border bg-card text-card-foreground">
        {rows.slice(0, listed).map((row) => (
          <li key={row.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-3 py-2">
            {children(row)}
          </li>
        ))}
      </ul>
      {left > 0 ? (
        <Button size="sm" variant="outline" className="self-start" onClick={() => setListed(listed + SHOWN)}>
          {t("showMore", { n: Math.min(SHOWN, left), left })}
        </Button>
      ) : null}
    </>
  )
}
