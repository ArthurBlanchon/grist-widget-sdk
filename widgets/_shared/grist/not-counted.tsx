/**
 * What a widget's totals leave out: the cells of a column of numbers that
 * hold none (hidden by the access rules, an error, a text), counted, with
 * what Grist shows for them. An empty cell leaves nothing out.
 */
import { gristCellText, useMessages, type GristCell } from "grist-widget-sdk"

import { messages } from "./messages"

/** The different texts named at most: a column in error can hold one per row. */
const NAMED = 3

/** What Grist shows for cells, each text once. */
export function textsOf(cells: readonly GristCell[]): string {
  const texts = [...new Set(cells.map((cell) => gristCellText(cell)))]
  return texts.slice(0, NAMED).join(", ") + (texts.length > NAMED ? "…" : "")
}

export function NotCounted({ cells }: { cells: readonly GristCell[] }) {
  const t = useMessages(messages)
  const left = cells.filter((cell) => cell.kind !== "number" && cell.kind !== "empty")
  if (!left.length) return null
  return (
    <p role="status" className="text-xs text-muted-foreground">
      {t("notCounted", { n: left.length, cells: textsOf(left) })}
    </p>
  )
}
