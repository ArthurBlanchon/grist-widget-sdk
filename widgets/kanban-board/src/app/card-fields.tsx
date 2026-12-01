import type { GristColumnInfo } from "grist-widget-sdk"

import { cellText } from "@shared/cell-text"
import { choiceColors, choiceStyles, type ChoiceStyle } from "@shared/choice-colors"

/** A column shown on the cards: its name, its type, and its choices' colours. */
export type CardField = { colId: string; label: string; type: string; styles: Map<string, ChoiceStyle> }

export function cardField(colId: string, column: GristColumnInfo | undefined): CardField {
  const type = (column?.type ?? "Any").split(":")[0] ?? "Any"
  const choice = type === "Choice" || type === "ChoiceList"
  return { colId, label: column?.label?.trim() || colId, type, styles: choiceStyles(choice ? column?.widgetOptions : undefined) }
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

/** A date as the person's language writes it: a Date's day as stored, a DateTime's in their own time. */
export function dateText(date: Date, type: string, locale: string): string {
  return type === "DateTime"
    ? date.toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" })
    : date.toLocaleDateString(locale, { timeZone: "UTC" })
}

/** The value as a screen reader hears it after its column's name. */
export function spoken(field: CardField, value: unknown, locale: string, yes: string, no: string): string {
  if (typeof value === "boolean") return value ? yes : no
  const date = asDate(value, field.type)
  return date ? dateText(date, field.type, locale) : cellText(value, locale)
}

function Chip({ value, style }: { value: string; style: ChoiceStyle | undefined }) {
  const colors = choiceColors(style)
  return (
    <span className={colors ? "rounded-sm px-1" : "rounded-sm bg-muted px-1"} style={colors}>
      {value}
    </span>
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
    <span className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
      {shown.map(({ field, value }) => {
        let content
        if (typeof value === "boolean") {
          content = (
            <>
              <span role="img" aria-label={`${field.label}: ${value ? yes : no}`}>
                {value ? "☑" : "☐"}
              </span>
              <span aria-hidden="true">{field.label}</span>
            </>
          )
        } else if (field.type === "Choice" && typeof value === "string") {
          content = <Chip value={value} style={field.styles.get(value)} />
        } else if (field.type === "ChoiceList" && Array.isArray(value)) {
          content = value.map((v) => <Chip key={String(v)} value={cellText(v, locale)} style={field.styles.get(String(v))} />)
        } else {
          content = spoken(field, value, locale, yes, no)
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
