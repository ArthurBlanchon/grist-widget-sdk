/**
 * A cell shown, by its column's type: the catalog's one way to read a value
 * that isn't edited (a card's line, a list's row). `GristCell` draws it, and
 * `cellShown()` says it in one line of text: a screen reader's label, a
 * search, a title.
 *
 * The value is decoded, as the section's rows give it. `cellField()` reads
 * what the column's settings add: its type, a choice's colours, a text Grist
 * shows as a link. A widget that can't read them (an access below `full`)
 * reads a cell by its value alone, with `valueShown()`.
 */
import { useMemo, type ReactNode } from "react"

import { cellText, httpUrl, useMessages, type GristColumnInfo } from "grist-widget-sdk"
import { SquareCheckIcon, SquareIcon } from "lucide-react"

import { choiceColors, choiceStyles, type ChoiceStyle } from "@shared/choice-colors"
import { isHyperlink, linkOf } from "@shared/links"
import { Badge } from "@shared/ui/badge"

import { messages } from "./messages"

/** A column as its cells are shown: its name, its type, its choices' colours, and whether Grist shows it as a link. */
export type CellField = { colId: string; label: string; type: string; styles: Map<string, ChoiceStyle>; hyperlink: boolean }

export function cellField(colId: string, column: GristColumnInfo | undefined): CellField {
  const type = (column?.type ?? "Any").split(":")[0] ?? "Any"
  const choice = type === "Choice" || type === "ChoiceList"
  return { colId, label: column?.label?.trim() || colId, type, styles: choiceStyles(choice ? column?.widgetOptions : undefined), hyperlink: isHyperlink(column) }
}

/** A decoded cell as a date, when its column holds dates: Grist may send the seconds since 1970. */
export function asDate(value: unknown, type: string): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
  if ((type === "Date" || type === "DateTime") && typeof value === "number" && Number.isFinite(value)) return new Date(value * 1000)
  return null
}

/** Nothing to show: a toggle's false is a value, an empty text, list or reference isn't. */
export function isEmpty(value: unknown): boolean {
  return value === null || value === undefined || value === "" || (Array.isArray(value) && value.length === 0)
}

// Making an Intl format costs far more than using it, and a list is thousands of cells.
const formats = new Map<string, { format(value: number | Date): string }>()
function kept(key: string, make: () => { format(value: number | Date): string }) {
  let format = formats.get(key)
  if (!format) formats.set(key, (format = make()))
  return format
}

/** A date as the person's language writes it, its month in words: a Date's day as stored, a DateTime's in their own time. */
export function dateText(date: Date, type: string, locale: string): string {
  return type === "DateTime"
    ? kept(`time ${locale}`, () => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" })).format(date)
    : kept(`day ${locale}`, () => new Intl.DateTimeFormat(locale, { timeZone: "UTC", dateStyle: "medium" })).format(date)
}

/** What the person calls a toggle's two values. */
export type CellLabels = { yes: string; no: string }

/** A toggle's two names in the widget's language, for a widget that has no words of its own for them. */
export function useCellLabels(): CellLabels {
  const t = useMessages(messages)
  return useMemo(() => ({ yes: t("yes"), no: t("no") }), [t])
}

/** The cell in one line of text: what a screen reader hears after its column's name. */
export function cellShown(field: CellField, value: unknown, locale: string, labels: CellLabels): string {
  if (typeof value === "boolean") return value ? labels.yes : labels.no
  const link = linkOf(value, field.hyperlink)
  if (link) return link.text
  const date = asDate(value, field.type)
  return date ? dateText(date, field.type, locale) : cellText(value, locale)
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

/** A choice as a badge, in its colours from Grist when it has some. */
function Chip({ value, style }: { value: string; style: ChoiceStyle | undefined }) {
  return (
    <Badge variant="secondary" style={choiceColors(style)}>
      {value}
    </Badge>
  )
}

/**
 * The cell, by its column's type: a toggle as a box ticked or not, a choice
 * as a badge in its colours, a link, and a number, a date, a reference or a
 * text as the person's language writes them.
 *
 * `labelled` puts the column's name with it, as a form's label reads (a
 * choice's badge says enough alone). A link is one the keyboard reaches,
 * opened in a new tab; inside a control that can hold nothing focusable,
 * `onOpenLink` takes its click instead.
 */
export function GristCell({
  field,
  value,
  locale,
  labels,
  labelled = false,
  onOpenLink,
}: {
  field: CellField
  value: unknown
  locale: string
  labels: CellLabels
  labelled?: boolean
  onOpenLink?: (url: string) => void
}): ReactNode {
  const name = labelled ? <span className="text-muted-foreground">{field.label}</span> : null
  if (typeof value === "boolean") {
    const Icon = value ? SquareCheckIcon : SquareIcon
    const said = value ? labels.yes : labels.no
    return (
      <>
        <Icon role="img" aria-hidden={false} aria-label={labelled ? `${field.label}: ${said}` : said} className="size-3.5 text-muted-foreground" />
        {labelled ? <span aria-hidden="true">{field.label}</span> : null}
      </>
    )
  }
  if (field.type === "Choice" && typeof value === "string") return <Chip value={value} style={field.styles.get(value)} />
  if (field.type === "ChoiceList" && Array.isArray(value)) {
    return value.map((v) => <Chip key={String(v)} value={cellText(v, locale)} style={field.styles.get(String(v))} />)
  }
  const link = linkOf(value, field.hyperlink)
  if (link) {
    const look = "break-all text-primary underline underline-offset-2"
    return (
      <>
        {name}
        {onOpenLink ? (
          <span
            data-slot="cell-link"
            title={link.url}
            className={`cursor-pointer ${look}`}
            onClick={(e) => {
              e.stopPropagation()
              onOpenLink(link.url)
            }}
            onDoubleClick={(e) => e.stopPropagation()}
          >
            {link.text}
          </span>
        ) : (
          <a href={httpUrl(link.url)} target="_blank" rel="noopener noreferrer" title={link.url} className={look}>
            {link.text}
          </a>
        )}
      </>
    )
  }
  return (
    <>
      {name}
      <span>{cellShown(field, value, locale, labels)}</span>
    </>
  )
}
