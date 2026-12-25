import type { CSSProperties } from "react"

import { tint, type ChoiceStyle } from "@shared/choice-colors"
import type { Colour } from "@shared/grist/settings"

/**
 * A column's colour (#182): a tint behind its cards and a dot by its name.
 * Auto, the default, takes the status's choice colour in Grist; on a board
 * whose statuses have no colour at all (a Text or Reference status, or
 * choices left uncoloured), a category of the theme by the column's place.
 * The widget's settings can set any column to a category, or to none.
 */

/** The theme's categories (widgets/_shared/theme.css), whole for a dot and faint for a tint. */
export const CATEGORIES = [
  { id: "category-1", tint: "bg-category-1/10 dark:bg-category-1/15", dot: "bg-category-1" },
  { id: "category-2", tint: "bg-category-2/10 dark:bg-category-2/15", dot: "bg-category-2" },
  { id: "category-3", tint: "bg-category-3/10 dark:bg-category-3/15", dot: "bg-category-3" },
  { id: "category-4", tint: "bg-category-4/10 dark:bg-category-4/15", dot: "bg-category-4" },
  { id: "category-5", tint: "bg-category-5/10 dark:bg-category-5/15", dot: "bg-category-5" },
  { id: "category-6", tint: "bg-category-6/10 dark:bg-category-6/15", dot: "bg-category-6" },
] as const

type Paint = { className?: string; style?: CSSProperties }

const GREY = { tint: { className: "bg-muted/60" }, dot: { className: "bg-muted-foreground/50" } }

/** How a column is painted: its tint and its dot. */
export function columnPaint(
  status: string,
  board: {
    /** The Status choices' colours in Grist. */
    styles: ReadonlyMap<string, ChoiceStyle>
    /** Every column, in order: a category by place stays put when one is hidden. */
    columns: readonly string[]
    colours: Readonly<Record<string, Colour>>
  },
): { tint: Paint; dot: Paint } {
  const chosen = board.colours[status]
  if (chosen === "none") return GREY
  const category = CATEGORIES.find((c) => c.id === chosen)
  if (category) return { tint: { className: category.tint }, dot: { className: category.dot } }
  const style = board.styles.get(status)
  if (style?.fillColor)
    return {
      tint: { className: "bg-data", style: { "--data": tint(style.fillColor, 0.45), "--data-dark": tint(style.fillColor, 0.14) } as CSSProperties },
      // The choice's text colour reads on light; its fill, on dark.
      dot: { className: "bg-data", style: { "--data": style.textColor ?? style.fillColor, "--data-dark": style.fillColor } as CSSProperties },
    }
  // Some choices have colours, not this one: grey, as Grist shows it.
  if (board.columns.some((s) => board.styles.get(s)?.fillColor)) return GREY
  const byPlace = CATEGORIES[Math.max(0, board.columns.indexOf(status)) % CATEGORIES.length]!
  return { tint: { className: byPlace.tint }, dot: { className: byPlace.dot } }
}
