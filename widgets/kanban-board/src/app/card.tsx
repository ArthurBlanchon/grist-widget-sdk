import type { ComponentProps } from "react"

import { useMessages, type GristCell, type GristColumnInfo } from "grist-widget-sdk"
import { ArrowRightLeftIcon, CalendarIcon } from "lucide-react"

import { cellLine, CellView, isBlank, useCellLabels } from "@shared/grist/cell"
import { isHyperlink, linkOf } from "@shared/links"
import { Badge } from "@shared/ui/badge"
import { Button } from "@shared/ui/button"
import { Card, CardContent } from "@shared/ui/card"
import { NativeSelect, NativeSelectOption } from "@shared/ui/native-select"

import { messages } from "./messages"

/** The cells that say where a card is, by the widget's own names: a column of Grist can be renamed under them. */
export type Place = { Status?: GristCell; Position?: GristCell; Lane?: GristCell }

export type Card = {
  id: number
  title: string
  status: string
  notes: string
  position: number | null
  /** The Fields columns' cells, in the order mapped; the Due date; the Color choice. */
  fields: readonly GristCell[]
  due: GristCell | undefined
  color: string | null
  /** Its swimlane, when Lane is mapped ("" for none). */
  lane: string
  /** What its row says of its place, as the board shows it: a move is written over that. Known once Grist has answered, for a move it shows meanwhile. */
  at: Place | Promise<Place>
}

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

/** Reads a card's fields that hold something, then its due date, each as text with its column's name. */
export function useFieldTexts(cardFields: readonly CardField[], dueField: CardField | null) {
  const yesNo = useCellLabels()
  /** A cell in one line, a link by its label: its address is for the panel. */
  const lineOf = (cell: GristCell, column: GristColumnInfo | undefined) => {
    const text = cellLine(cell, column, yesNo)
    return linkOf(text, isHyperlink(column))?.text ?? text
  }
  return (card: Card) =>
    [...cardFields.map((field, i) => ({ field, cell: card.fields[i] })), ...(dueField ? [{ field: dueField, cell: card.due }] : [])].flatMap(({ field, cell }) =>
      isBlank(cell) ? [] : [{ label: field.label, text: lineOf(cell, field.column) }],
    )
}

type BoardCardProps = {
  card: Card
  /** Its column, and its lane. */
  label: string
  colour: string | undefined
  fields: readonly CardField[]
  due: CardField | null
  /** Past its due date. */
  late: boolean
}

/** A card: one button, that shows its title, notes, fields and due date. */
export function BoardCard({ card, label, colour, fields, due, late, ...button }: BoardCardProps & ComponentProps<typeof Card>) {
  const t = useMessages(messages)
  const yesNo = useCellLabels()
  // Its name for a screen reader: its title, notes and column, then its fields and due date.
  const base = card.notes ? t("cardNotes", { title: card.title, notes: card.notes, status: label }) : t("card", { title: card.title, status: label })
  const more = useFieldTexts(fields, due)(card).map(({ label, text }) => `${label}: ${text}`)
  if (late) more.push(t("overdue"))
  return (
    <Card
      role="button"
      aria-label={more.length ? `${base}; ${more.join(", ")}` : base}
      aria-describedby="card-hint"
      {...button}
      className={`cursor-grab gap-0 rounded-lg py-0 shadow-sm transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring aria-pressed:ring-2 aria-pressed:ring-primary/40 data-grabbed:shadow-lg data-grabbed:ring-2 data-grabbed:ring-ring`}
    >
      <CardContent className="flex flex-col gap-2 p-3">
        {/* Without a colour, its room stays: the actions of a chosen card lie there, clear of its title. */}
        <span aria-hidden="true" data-slot="card-colour" className="h-1.5 w-10 rounded-full" style={{ backgroundColor: colour }} />
        <span className="text-sm leading-snug font-medium">{card.title}</span>
        {card.notes ? <span className="line-clamp-2 text-xs text-muted-foreground">{card.notes}</span> : null}
        <CardFields fields={fields} cells={card.fields} />
        {due && !isBlank(card.due) ? (
          <span className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline" className={late ? "border-destructive text-destructive" : "text-muted-foreground"}>
              <CalendarIcon aria-hidden="true" />
              <span title={due.label}>{cellLine(card.due, due.column, yesNo)}</span>
            </Badge>
            {late ? (
              <Badge variant="outline" className="border-destructive text-destructive">
                {t("overdue")}
              </Badge>
            ) : null}
          </span>
        ) : null}
      </CardContent>
    </Card>
  )
}

type CardActionsProps = {
  title: string
  /** What the "Move to…" menu offers; null in a document open read-only. */
  moves: readonly { value: string; label: string; run: () => void }[] | null
  onOpen: () => void
  dragging: boolean
}

/** What can be done to the chosen card: in its top corner, over the gap above it, so that choosing a card moves no other. */
export function CardActions({ title, moves, onOpen, dragging }: CardActionsProps) {
  const t = useMessages(messages)
  return (
    <div
      className={`absolute -top-2 right-2 flex items-center rounded-lg border bg-background shadow-sm ${dragging ? "pointer-events-none" : ""}`}
      // A double click's second press would open the list.
      onMouseDown={(e) => {
        if (e.detail > 1) e.preventDefault()
      }}
    >
      {moves ? (
        // Its words are in its list: written here, they would lie over the middle of the card's top, where a hand takes it.
        <div title={t("moveToPlaceholder")} className="relative w-12">
          <ArrowRightLeftIcon aria-hidden="true" className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2" />
          <NativeSelect
            aria-label={t("moveTo", { title })}
            value=""
            className="h-7 border-0 py-0 pr-0 pl-12 text-xs dark:bg-transparent"
            onKeyDown={(e) => e.stopPropagation()}
            onChange={(e) => moves.find(({ value }) => value === e.target.value)?.run()}
          >
            <NativeSelectOption value="">{t("moveToPlaceholder")}</NativeSelectOption>
            {moves.map(({ value, label }) => (
              <NativeSelectOption key={value} value={value}>
                {label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      ) : null}
      <Button size="xs" variant="ghost" aria-label={t("openCard")} onClick={onOpen}>
        {t("open")}
      </Button>
    </div>
  )
}
