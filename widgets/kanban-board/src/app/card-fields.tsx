import type { GristCell, GristColumnInfo } from "grist-widget-sdk"

import { CellView, isBlank } from "@shared/grist/cell"

/** A column shown on the cards: its id, and its settings once read. */
export type CardField = { colId: string; label: string; column: GristColumnInfo | undefined }

/** Opens a link in a new tab, without the page it opens reaching back. */
export function openLink(url: string) {
  window.open(url, "_blank", "noopener,noreferrer")
}

/**
 * A card's mapped fields, each as Grist shows it (CellView), an empty one
 * left out. A link opens in a new tab: the card is one button, which can hold
 * nothing focusable, so the text takes the click, and the keyboard reaches
 * the link in the card's panel.
 */
export function CardFields({ fields, cells }: { fields: readonly CardField[]; cells: readonly GristCell[] }) {
  const shown = fields.flatMap((field, i) => (isBlank(cells[i]) ? [] : [{ field, cell: cells[i] as GristCell }]))
  if (shown.length === 0) return null
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
      {shown.map(({ field, cell }) => (
        <span key={field.colId} title={field.label} className="flex flex-wrap items-center gap-1">
          <CellView cell={cell} column={field.column} label={field.label} onOpenLink={openLink} />
        </span>
      ))}
    </span>
  )
}
