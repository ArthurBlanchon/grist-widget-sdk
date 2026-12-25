/**
 * A cell shown, as Grist's grid shows it: the catalog's one way to draw what
 * isn't edited (a card's line, a list's row). `CellView` draws it, and
 * `cellLine()` says it in one line of text: a screen reader's label, a
 * search, a title.
 *
 * `dateText()` and `valueShown()` read a decoded value, for the widgets that
 * don't read cells yet.
 */
import { useMemo, type ReactNode } from "react"

import { cellText, gristCellText, httpUrl, useMessages, type GristCell as Cell, type GristColumnInfo, type GristTextColumn } from "grist-widget-sdk"
import { SquareCheckIcon, SquareIcon } from "lucide-react"

import { choiceColors, choiceStyles, type ChoiceStyle } from "@shared/choice-colors"
import { isHyperlink, linkOf } from "@shared/links"
import { Badge } from "@shared/ui/badge"

import { messages } from "./messages"

// Making an Intl format costs far more than using it, and a list is thousands of cells.
const formats = new Map<string, { format(value: number | Date): string }>()
function kept(key: string, make: () => { format(value: number | Date): string }) {
  let format = formats.get(key)
  if (!format) formats.set(key, (format = make()))
  return format
}

/**
 * A date as the person's language writes it, its month in words: a Date's
 * day as stored, a DateTime's day and time on its column's clock, as Grist
 * shows it. That clock is the one the value carries (the plugin API's
 * `timezone`), or `timeZone` (the column's); the person's
 * own when neither says.
 */
export function dateText(date: Date, type: string, locale: string, timeZone?: string): string {
  if (type !== "DateTime") return kept(`day ${locale}`, () => new Intl.DateTimeFormat(locale, { timeZone: "UTC", dateStyle: "medium" })).format(date)
  const { timezone } = date as { timezone?: unknown }
  const zone = typeof timezone === "string" && timezone ? timezone : timeZone
  return kept(`time ${zone ?? ""} ${locale}`, () => {
    const style = { dateStyle: "medium", timeStyle: "short" } as const
    try {
      return new Intl.DateTimeFormat(locale, zone ? { ...style, timeZone: zone } : style)
    } catch {
      // A time zone this browser doesn't know: UTC's clock, as the form's field.
      return new Intl.DateTimeFormat(locale, { ...style, timeZone: "UTC" })
    }
  }).format(date)
}

/** What the person calls a toggle's two values. */
export type CellLabels = { yes: string; no: string }

/** A toggle's two names in the widget's language, for a widget that has no words of its own for them. */
export function useCellLabels(): CellLabels {
  const t = useMessages(messages)
  return useMemo(() => ({ yes: t("yes"), no: t("no") }), [t])
}

/**
 * A cell in one line of text by its value alone, for a widget that can't
 * read its column's settings: a date as `dateText()` writes it (with its
 * time when it carries its column's `timezone`, as a DateTime does), a
 * toggle by its two names, a number as Grist writes one that has no format
 * (the language's decimal mark, no thousands), a list's items with commas.
 */
export function valueShown(value: unknown, locale: string, labels: CellLabels): string {
  if (typeof value === "boolean") return value ? labels.yes : labels.no
  if (typeof value === "number") {
    return kept(`plain ${locale}`, () => new Intl.NumberFormat(locale, { useGrouping: false, maximumFractionDigits: 10 })).format(value)
  }
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return ""
    return dateText(value, typeof (value as { timezone?: unknown }).timezone === "string" ? "DateTime" : "Date", locale)
  }
  if (Array.isArray(value)) return value.map((v) => valueShown(v, locale, labels)).join(", ")
  return cellText(value, locale)
}

/** Nothing to show: a toggle that is off, or a hidden cell, is something. */
export const isBlank = (cell: Cell | undefined): cell is undefined | { kind: "empty" } => !cell || cell.kind === "empty"

/** A cell in one line of text, as Grist shows it: a toggle by its two names, a link by its text. */
export function cellLine(cell: Cell, column: GristTextColumn | undefined, labels: CellLabels): string {
  if (cell.kind === "bool") return cell.value ? labels.yes : labels.no
  const text = gristCellText(cell, column)
  return linkOf(text, isHyperlink(column))?.text ?? text
}

// Read once per column: a board draws the same choices on every card.
const readStyles = new WeakMap<GristColumnInfo, Map<string, ChoiceStyle>>()
function stylesOf(column: GristColumnInfo): Map<string, ChoiceStyle> {
  let styles = readStyles.get(column)
  if (!styles) readStyles.set(column, (styles = choiceStyles(column.widgetOptions)))
  return styles
}

/**
 * A cell as Grist shows it: a toggle as a box ticked or not, a choice as a
 * badge in its colours, a link, anything else as its text in the column's
 * format; what isn't a value (hidden, an error) in a quiet colour.
 *
 * `label` is put with it, as a form's label reads (a choice's badge says
 * enough alone). A link is one the keyboard reaches, opened in a new tab;
 * inside a control that can hold nothing focusable, `onOpenLink` takes its
 * click instead.
 */
export function CellView({
  cell,
  column,
  label,
  onOpenLink,
}: {
  cell: Cell
  column: GristColumnInfo | undefined
  label?: string
  onOpenLink?: (url: string) => void
}): ReactNode {
  const labels = useCellLabels()
  if (cell.kind === "bool") return <Toggle on={cell.value} said={cellLine(cell, column, labels)} label={label} />
  const text = gristCellText(cell, column)
  if (column?.type === "Choice" && cell.kind === "text") return <Chip value={text} style={stylesOf(column).get(text)} />
  if (column?.type === "ChoiceList" && cell.kind === "list") {
    return cell.value.map((item, i) => <Chip key={i} value={gristCellText(item)} style={stylesOf(column).get(gristCellText(item))} />)
  }
  const link = linkOf(text, isHyperlink(column))
  const quiet = cell.kind === "hidden" || cell.kind === "error" || cell.kind === "pending"
  return (
    <>
      {label ? <span className="text-muted-foreground">{label}</span> : null}
      {link ? <Link link={link} onOpen={onOpenLink} /> : <span className={quiet ? "text-muted-foreground" : undefined}>{text}</span>}
    </>
  )
}

function Toggle({ on, said, label }: { on: boolean; said: string; label?: string }) {
  const Icon = on ? SquareCheckIcon : SquareIcon
  return (
    <>
      <Icon role="img" aria-hidden={false} aria-label={label ? `${label}: ${said}` : said} className="size-3.5 text-muted-foreground" />
      {label ? <span aria-hidden="true">{label}</span> : null}
    </>
  )
}

function Link({ link, onOpen }: { link: { text: string; url: string }; onOpen?: (url: string) => void }) {
  const look = "break-all text-primary underline underline-offset-2"
  if (!onOpen) {
    return (
      <a href={httpUrl(link.url)} target="_blank" rel="noopener noreferrer" title={link.url} className={look}>
        {link.text}
      </a>
    )
  }
  return (
    <span
      data-slot="cell-link"
      title={link.url}
      className={`cursor-pointer ${look}`}
      onClick={(e) => {
        e.stopPropagation()
        onOpen(link.url)
      }}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {link.text}
    </span>
  )
}

/** A choice as a badge, in its colours from Grist when it has some. */
function Chip({ value, style }: { value: string; style: ChoiceStyle | undefined }) {
  return (
    <Badge variant="secondary" style={choiceColors(style)}>
      {value}
    </Badge>
  )
}
