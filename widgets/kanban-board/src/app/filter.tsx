import { gristCellText } from "grist-widget-sdk"

import { isBlank } from "@shared/grist/cell"
import { findIn } from "@shared/grist/find"

import type { Card, CardField } from "./card"
import type { View } from "./view"

/** The cards a person's view lets through (#168): those its search finds, among those with the values it filters on. */
export function cardFilter(view: View, cards: readonly Card[], cardFields: readonly CardField[], colorField: CardField | null, fieldTexts: (card: Card) => { text: string }[]) {
  /** A card's values in a field shown on it, as text. */
  const valuesOf = (card: Card, colId: string): string[] => {
    const i = cardFields.findIndex((f) => f.colId === colId)
    if (i < 0) return colId === colorField?.colId && card.color ? [card.color] : []
    const cell = card.fields[i]
    return isBlank(cell) ? [] : cell.kind === "list" ? cell.value.map((item) => gristCellText(item)) : [gristCellText(cell)]
  }
  return findIn(view, cards, {
    fields: [...cardFields, ...(colorField ? [colorField] : [])],
    valuesOf,
    textOf: (card) => [card.title, card.notes, ...fieldTexts(card).map(({ text }) => text)].join("\n"),
  })
}
