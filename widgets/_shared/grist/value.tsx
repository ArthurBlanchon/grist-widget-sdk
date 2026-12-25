/**
 * A cell shown, as Grist shows it: a choice in its colours, a toggle as a
 * box, a link that opens, anything else as its column writes it. What isn't
 * a value says so, and never passes for an empty cell: hidden by the access
 * rules, in error, or not of its column's type.
 */
import type { ReactNode } from "react"

import { gristCellText, httpUrl, useMessages, type GristCell, type GristColumnInfo } from "grist-widget-sdk"
import { LockIcon, SquareCheckIcon, SquareIcon } from "lucide-react"

import { choiceColors, choiceStyles } from "@shared/choice-colors"
import { cn } from "@shared/lib/utils"
import { isHyperlink, linkOf } from "@shared/links"
import { Badge } from "@shared/ui/badge"

import { kitMessages } from "./kit-messages"
import { cellOf, columnOf, labelOf, type GristTableRow } from "./table"

/**
 * One cell of a row that `useTable()` gives. `label` is what to call it
 * beside its value: a text, or `true` for its column's own label.
 */
export function GristValue({ row, column, label, strong = false }: { row: GristTableRow; column: string; label?: string | true; strong?: boolean }): ReactNode {
  const info = columnOf(row, column)
  const value = <Value cell={cellOf(row, column)} column={info} />
  const body = strong ? <span className="font-medium">{value}</span> : value
  if (label === undefined) return body
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5">
      <span className="text-muted-foreground">{label === true ? labelOf(row, column) : label}</span>
      {body}
    </span>
  )
}

function Value({ cell, column }: { cell: GristCell; column: GristColumnInfo }): ReactNode {
  const t = useMessages(kitMessages)
  switch (cell.kind) {
    case "empty":
      return <Quiet>{t("none")}</Quiet>
    case "pending":
      return <Quiet>{t("loading")}</Quiet>
    case "hidden":
      return (
        <Quiet className="inline-flex items-center gap-1">
          <LockIcon className="size-3.5 shrink-0" aria-hidden />
          {t("hiddenField")}
        </Quiet>
      )
    case "error":
    case "misfit":
      return (
        <span className="wrap-anywhere text-destructive" title={cell.kind === "error" ? cell.message : undefined}>
          {gristCellText(cell, column)}
        </span>
      )
    case "bool": {
      const Icon = cell.value ? SquareCheckIcon : SquareIcon
      return <Icon role="img" aria-hidden={false} aria-label={t(cell.value ? "yes" : "no")} className="inline size-4 text-muted-foreground" />
    }
    case "refs":
      // A file has no text of its own: its row's number says nothing.
      if (cell.table === "_grist_Attachments") return <span>{t("files", { n: cell.value.length })}</span>
  }
  const choices = column.type === "Choice" ? [cell] : column.type === "ChoiceList" && cell.kind === "list" ? cell.value : null
  if (choices) {
    const styles = choiceStyles(column.widgetOptions)
    return (
      <span className="inline-flex flex-wrap gap-1">
        {choices.map((choice) => {
          const text = gristCellText(choice)
          return (
            <Badge key={text} variant="secondary" style={choiceColors(styles.get(text))}>
              {text}
            </Badge>
          )
        })}
      </span>
    )
  }
  const text = gristCellText(cell, column)
  const link = cell.kind === "text" ? linkOf(text, isHyperlink(column)) : null
  if (link) {
    return (
      <a href={httpUrl(link.url)} target="_blank" rel="noopener noreferrer" title={link.url} className="break-all text-primary underline underline-offset-2">
        {link.text}
      </a>
    )
  }
  // An amount or a date cut in two lines reads as two.
  return <span className={cell.kind === "number" || cell.kind === "date" ? "whitespace-nowrap" : "wrap-anywhere whitespace-pre-line"}>{text}</span>
}

function Quiet({ className, children }: { className?: string; children: ReactNode }) {
  return <span className={cn("text-muted-foreground", className)}>{children}</span>
}
