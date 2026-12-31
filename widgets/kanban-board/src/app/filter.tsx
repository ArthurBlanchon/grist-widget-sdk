import { cellValues, findIn } from "@shared/grist/find"

import type { Card, CardField } from "./card"
import type { View } from "./view"

/** The cards a person's view lets through (#168): those its search finds, among those with the values it filters on. */
export function cardFilter(view: View, cards: readonly Card[], cardFields: readonly CardField[], colorField: CardField | null, dueField: CardField | null, fieldTexts: (card: Card) => { text: string }[]) {
  /** A card's values in a field shown on it, as text. */
  const valuesOf = (card: Card, colId: string): string[] => {
    const i = cardFields.findIndex((f) => f.colId === colId)
    if (i < 0) return colId === dueField?.colId ? cellValues(card.due) : colId === colorField?.colId && card.color ? [card.color] : []
    return cellValues(card.fields[i])
  }
  return findIn(view, cards, {
    fields: [...cardFields, ...(colorField ? [colorField] : []), ...(dueField ? [dueField] : [])],
    valuesOf,
    textOf: (card) => [card.title, card.notes, ...fieldTexts(card).map(({ text }) => text)].join("\n"),
  })
}
