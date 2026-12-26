import { gristCellText, normalizeGristChoiceListEntries, useMessages } from "grist-widget-sdk"
import { XIcon } from "lucide-react"

import { isBlank } from "@shared/grist/cell"
import { Button } from "@shared/ui/button"
import { NativeSelect, NativeSelectOption } from "@shared/ui/native-select"

import type { Card, CardField } from "./card"
import { messages } from "./messages"
import { fold, NO_VIEW, type View } from "./view"

/** Values a filter shows as buttons; past them, a list. */
const FILTER_BUTTONS = 8

/** The cards a person's view lets through (#168): those its search finds, among those with the values it filters on. */
export function cardFilter(view: View, cards: readonly Card[], cardFields: readonly CardField[], colorField: CardField | null, fieldTexts: (card: Card) => { text: string }[]) {
  const filterable = [...cardFields, ...(colorField ? [colorField] : [])].filter(
    (f, i, all) => (f.column?.type === "Choice" || f.column?.type === "ChoiceList") && all.findIndex((g) => g.colId === f.colId) === i,
  )
  /** A card's values in a field shown on it, as text. */
  const valuesOf = (card: Card, colId: string): string[] => {
    const i = cardFields.findIndex((f) => f.colId === colId)
    if (i < 0) return colId === colorField?.colId && card.color ? [card.color] : []
    const cell = card.fields[i]
    return isBlank(cell) ? [] : cell.kind === "list" ? cell.value.map((item) => gristCellText(item)) : [gristCellText(cell)]
  }
  const filterField = filterable.find((f) => f.colId === view.filter?.colId) ?? null
  const chosen = filterField ? (view.filter?.values ?? []) : []
  const filterValues = filterField
    ? [
        ...new Set([
          ...normalizeGristChoiceListEntries(filterField.column?.widgetOptions).map((c) => c.value),
          ...cards.flatMap((c) => valuesOf(c, filterField.colId)),
        ]),
      ]
    : []
  const search = fold(view.search.trim())
  const filtering = search !== "" || chosen.length > 0
  const matches = (card: Card) => {
    if (chosen.length > 0 && !valuesOf(card, filterField!.colId).some((v) => chosen.includes(v))) return false
    if (!search) return true
    return fold([card.title, card.notes, ...fieldTexts(card).map(({ text }) => text)].join("\n")).includes(search)
  }
  return { filterable, filterField, filterValues, chosen, filtering, matches }
}

type Props = { filter: ReturnType<typeof cardFilter>; view: View; setView: (view: View) => void }

/** The list of the fields to filter on. */
export function FilterBy({ filter: { filterable, filterField }, view, setView }: Props) {
  const t = useMessages(messages)
  if (filterable.length === 0) return null
  return (
    <div className="w-40">
      <NativeSelect
        aria-label={t("filterBy")}
        value={filterField?.colId ?? ""}
        onChange={(e) => setView({ ...view, filter: e.target.value ? { colId: e.target.value, values: [] } : null })}
      >
        <NativeSelectOption value="">{t("noFilter")}</NativeSelectOption>
        {filterable.map((f) => (
          <NativeSelectOption key={f.colId} value={f.colId}>
            {f.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  )
}

/** The values of the field chosen, and "Show all". */
export function FilterBar({ filter: { filterField, filterValues, chosen, filtering }, view, setView }: Props) {
  const t = useMessages(messages)
  if (!filterField && !filtering) return null
  return (
    <div className="flex flex-wrap items-center gap-1.5 border-b bg-background px-4 py-2">
      {filterField ? (
        <>
          <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{filterField.label}</span>
          {filterValues.length > FILTER_BUTTONS ? (
            <div className="w-40">
              <NativeSelect
                aria-label={filterField.label}
                value={chosen[0] ?? ""}
                onChange={(e) => setView({ ...view, filter: { colId: filterField.colId, values: e.target.value ? [e.target.value] : [] } })}
              >
                <NativeSelectOption value="">{t("allValues")}</NativeSelectOption>
                {filterValues.map((v) => (
                  <NativeSelectOption key={v} value={v}>
                    {v}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
          ) : (
            <div role="group" aria-label={filterField.label} className="flex flex-wrap gap-1">
              {filterValues.map((v) => {
                const on = chosen.includes(v)
                return (
                  <Button
                    key={v}
                    size="xs"
                    variant={on ? "secondary" : "outline"}
                    aria-pressed={on}
                    onClick={() => setView({ ...view, filter: { colId: filterField.colId, values: on ? chosen.filter((x) => x !== v) : [...chosen, v] } })}
                  >
                    {v}
                  </Button>
                )
              })}
            </div>
          )}
        </>
      ) : null}
      {filtering ? (
        <Button size="xs" variant="ghost" className="ml-auto" onClick={() => setView({ ...NO_VIEW, folded: view.folded })}>
          <XIcon />
          {t("showAll")}
        </Button>
      ) : null}
    </div>
  )
}
