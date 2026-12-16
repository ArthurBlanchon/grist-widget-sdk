import { httpUrl, type GristColumnInfo } from "grist-widget-sdk"

import { SquareCheckIcon, SquareIcon } from "lucide-react"

import { cellText } from "@shared/cell-text"
import { choiceColors, choiceStyles, type ChoiceStyle } from "@shared/choice-colors"
import { Badge } from "@shared/ui/badge"

/** A column shown on the cards: its name, its type, its choices' colours, and whether Grist shows it as a link. */
export type CardField = { colId: string; label: string; type: string; styles: Map<string, ChoiceStyle>; hyperlink: boolean }

export function cardField(colId: string, column: GristColumnInfo | undefined): CardField {
  const type = (column?.type ?? "Any").split(":")[0] ?? "Any"
  const choice = type === "Choice" || type === "ChoiceList"
  return { colId, label: column?.label?.trim() || colId, type, styles: choiceStyles(choice ? column?.widgetOptions : undefined), hyperlink: isHyperlink(column) }
}

/** A Text column Grist shows as a link (its HyperLink cell format). */
export function isHyperlink(column: GristColumnInfo | undefined): boolean {
  return column?.widgetOptions?.widget === "HyperLink"
}

/**
 * A cell as a link, or null: a HyperLink cell is its text then its URL ("Grist
 * https://getgrist.com"), the URL alone when it has no text; any other text
 * cell is a link when it is one http(s) URL. Only http(s) URLs (httpUrl),
 * a bare host in a HyperLink cell taken as https.
 */
export function linkOf(value: unknown, hyperlink: boolean): { text: string; url: string } | null {
  if (typeof value !== "string") return null
  const text = value.trim()
  if (!text) return null
  if (!hyperlink) {
    const url = /\s/.test(text) ? undefined : httpUrl(text)
    return url ? { text, url } : null
  }
  const at = text.search(/\S+$/)
  const target = text.slice(at)
  const url = httpUrl(target) ?? (/^[\w-]+(\.[\w-]+)+([/?#]|$)/.test(target) ? httpUrl(`https://${target}`) : undefined)
  return url ? { text: text.slice(0, at).trim() || target, url } : null
}

/** Opens a link in a new tab, without the page it opens reaching back. */
export function openLink(url: string) {
  window.open(url, "_blank", "noopener,noreferrer")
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

/** A date as the person's language writes it, its month in words: a Date's day as stored, a DateTime's in their own time. */
export function dateText(date: Date, type: string, locale: string): string {
  return type === "DateTime"
    ? date.toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" })
    : date.toLocaleDateString(locale, { timeZone: "UTC", dateStyle: "medium" })
}

/** The value as a screen reader hears it after its column's name. */
export function spoken(field: CardField, value: unknown, locale: string, yes: string, no: string): string {
  if (typeof value === "boolean") return value ? yes : no
  const link = linkOf(value, field.hyperlink)
  if (link) return link.text
  const date = asDate(value, field.type)
  return date ? dateText(date, field.type, locale) : cellText(value, locale)
}

/** A choice as a badge, in its colours from Grist when it has some. */
function Chip({ value, style }: { value: string; style: ChoiceStyle | undefined }) {
  return (
    <Badge variant="secondary" style={choiceColors(style)}>
      {value}
    </Badge>
  )
}

/** A card's mapped fields, each by its type, an empty one left out. */
export function CardFields({
  fields,
  values,
  locale,
  yes,
  no,
}: {
  fields: readonly CardField[]
  values: readonly unknown[]
  locale: string
  yes: string
  no: string
}) {
  const shown = fields.map((field, i) => ({ field, value: values[i] })).filter(({ value }) => !isEmpty(value))
  if (shown.length === 0) return null
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
      {shown.map(({ field, value }) => {
        let content
        if (typeof value === "boolean") {
          const Icon = value ? SquareCheckIcon : SquareIcon
          content = (
            <>
              <Icon role="img" aria-hidden={false} aria-label={`${field.label}: ${value ? yes : no}`} className="size-3.5 text-muted-foreground" />
              <span aria-hidden="true">{field.label}</span>
            </>
          )
        } else if (field.type === "Choice" && typeof value === "string") {
          content = <Chip value={value} style={field.styles.get(value)} />
        } else if (field.type === "ChoiceList" && Array.isArray(value)) {
          content = value.map((v) => <Chip key={String(v)} value={cellText(v, locale)} style={field.styles.get(String(v))} />)
        } else if (linkOf(value, field.hyperlink)) {
          // A link opens in a new tab. The card is one button, which can hold nothing focusable:
          // the text takes the click, and the keyboard reaches the link in the card's panel.
          const link = linkOf(value, field.hyperlink)!
          content = (
            <>
              <span className="text-muted-foreground">{field.label}</span>
              <span
                data-slot="card-link"
                title={link.url}
                className="cursor-pointer break-all text-primary underline underline-offset-2"
                onClick={(e) => {
                  e.stopPropagation()
                  openLink(link.url)
                }}
                onDoubleClick={(e) => e.stopPropagation()}
              >
                {link.text}
              </span>
            </>
          )
        } else {
          // A number, a reference or a text after its column's name, as a form's label reads.
          content = (
            <>
              <span className="text-muted-foreground">{field.label}</span>
              <span>{spoken(field, value, locale, yes, no)}</span>
            </>
          )
        }
        return (
          <span key={field.colId} title={field.label} className="flex flex-wrap items-center gap-1">
            {content}
          </span>
        )
      })}
    </span>
  )
}
