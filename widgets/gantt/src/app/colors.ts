import { readableOn, type ChoiceStyle } from "@shared/choice-colors"

/**
 * Bar and group colours. A Choice column's own colours (set in Grist) are
 * data and are used as they are (`@shared/choice-colors`); everything else
 * is a theme token, so the Gantt follows the shared theme, light and dark.
 */

export { choiceStyles, cssColor, readableOn, type ChoiceStyle } from "@shared/choice-colors"

const GROUP_TOKENS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"] as const
export const DEFAULT_BAR = { fillColor: "var(--primary)", textColor: "var(--primary-foreground)" }

export const groupColor = (choice: ChoiceStyle | undefined, index: number) =>
  choice?.fillColor ?? GROUP_TOKENS[index % GROUP_TOKENS.length]!

/** A bar's colours: its status choice's, or the theme's. */
export function barStyle(choice: ChoiceStyle | undefined): { fillColor: string; textColor: string } {
  if (!choice?.fillColor) return DEFAULT_BAR
  return { fillColor: choice.fillColor, textColor: choice.textColor ?? readableOn(choice.fillColor) }
}
