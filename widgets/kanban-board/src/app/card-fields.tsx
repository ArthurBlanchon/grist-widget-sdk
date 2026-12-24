import { GristCell, isEmpty, type CellField, type CellLabels } from "@shared/grist/cell"

/** Opens a link in a new tab, without the page it opens reaching back. */
export function openLink(url: string) {
  window.open(url, "_blank", "noopener,noreferrer")
}

/**
 * A card's mapped fields, each by its type (GristCell), an empty one left
 * out. A link opens in a new tab: the card is one button, which can hold
 * nothing focusable, so the text takes the click, and the keyboard reaches
 * the link in the card's panel.
 */
export function CardFields({ fields, values, locale, labels }: { fields: readonly CellField[]; values: readonly unknown[]; locale: string; labels: CellLabels }) {
  const shown = fields.map((field, i) => ({ field, value: values[i] })).filter(({ value }) => !isEmpty(value))
  if (shown.length === 0) return null
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
      {shown.map(({ field, value }) => (
        <span key={field.colId} title={field.label} className="flex flex-wrap items-center gap-1">
          <GristCell field={field} value={value} locale={locale} labels={labels} labelled onOpenLink={openLink} />
        </span>
      ))}
    </span>
  )
}
