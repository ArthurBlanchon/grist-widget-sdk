import { useEffect, useRef, useState, type KeyboardEvent } from "react"

import { useMessages } from "grist-widget-sdk"

import type { Card } from "./card"
import { messages } from "./messages"

const ARROWS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]

/** What the keyboard asks of the board. */
type Board = {
  cards: readonly Card[]
  /** The columns in a card's lane, in order, each with the cards it lists. */
  around: (card: Card) => readonly { status: string; cards: readonly Card[] }[]
  /** Moves a card before another (null: the end); null when there is no move to make. */
  moveCard: (card: Card, status: string, beforeId?: number | null) => Promise<boolean> | null
  /** Writes a card's place as it is given. */
  place: (card: Card, status: string, position: number | null, lane: string) => Promise<boolean>
  openCard: (card: Card) => void
  /** Tells a screen reader. */
  tell: (text: string) => void
}

/**
 * The board from the keyboard (#169): one Tab stop per column, the arrow keys
 * go from card to card, Enter opens one. Space picks a card up: the arrow keys
 * move it, Space drops it, Escape puts it back. Alt with an arrow key moves a
 * card at once.
 */
export function useKeyboard({ cards, around, moveCard, place, openCard, tell }: Board) {
  const t = useMessages(messages)
  // A card the keyboard goes to that a long column hasn't rendered yet: rendered, then focused.
  const [focusTarget, setFocusTarget] = useState<number | null>(null)
  // A card moved from the keyboard keeps the focus in its new column, and the move is announced.
  const cardRefs = useRef(new Map<number, HTMLElement>())
  const focusAfterMove = useRef<{ id: number; status: string } | null>(null)

  // The last move from the keyboard, until Grist answers.
  const lastMove = useRef<{ id: number; done: Promise<boolean> } | null>(null)

  // The card picked up from the keyboard (Space): as it was, to put it back (Escape), and the column its moves have left it in.
  // Elsewhere, someone else has moved it: it is no longer picked up, or Escape would undo that.
  const [picked, setPicked] = useState<{ from: Card; status: string } | null>(null)
  const grabbed = picked && cards.some((c) => c.id === picked.from.id && c.status === picked.status && c.lane === picked.from.lane) ? picked.from : null
  // The card last focused: its column's Tab stop (#169).
  const [focusedId, setFocusedId] = useState<number | null>(null)
  /** The card of a column that Tab stops on: the one last focused, else the selected one, else the first. */
  const tabStop = (list: readonly Card[], selectedId: number | undefined) => (list.find((c) => c.id === focusedId) ?? list.find((c) => c.id === selectedId) ?? list[0])?.id

  /**
   * Focuses a card. One a long column hasn't rendered yet is rendered, then
   * focused; one no column lists (collapsed, past the 20 shown, out of the
   * person's view) can't be, and isn't waited for.
   */
  function focusCard(id: number) {
    const el = cardRefs.current.get(id)
    if (el) return el.focus()
    const card = cards.find((c) => c.id === id)
    if (card && around(card).some((column) => column.cards.some((c) => c.id === id))) setFocusTarget(id)
  }

  useEffect(() => {
    const pending = focusAfterMove.current
    if (!pending) return
    const moved = cards.find((c) => c.id === pending.id)
    if (moved?.status !== pending.status) return
    focusCard(moved.id)
    focusAfterMove.current = null
    // When the cards change: focusCard reads them, and a move is done once they say so.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [cards])

  /** The focus goes back with a card Grist refused to move; from a collapsed column, which shows none, the page has it. It is no longer picked up. */
  function comeBack(card: Card) {
    setPicked((was) => (was?.from.id === card.id ? null : was))
    if ([cardRefs.current.get(card.id), document.body].includes(document.activeElement as HTMLElement)) focusAfterMove.current = { id: card.id, status: card.status }
  }

  /** After a move from the keyboard, if there is one: the focus goes to the card in `status`, and once Grist has taken it, the move is told; a refused one shows its error. */
  function follow({ id }: Card, status: string, done: Promise<boolean> | null, text: string) {
    if (!done) return
    focusAfterMove.current = { id, status }
    setPicked((was) => (was?.from.id === id ? { ...was, status } : was))
    lastMove.current = { id, done }
    void done.then((taken) => {
      if (taken) tell(text)
      if (lastMove.current?.done !== done) return
      lastMove.current = null
      // An earlier move's rows can still show for an instant: the focus then goes back to the card with this one's.
      if (taken && document.activeElement === cardRefs.current.get(id)) focusAfterMove.current = { id, status }
    })
  }

  /** Tells where a card was left: at once, or once Grist has taken the move that brought it there. */
  function tellPlace({ id }: Card, text: string) {
    if (lastMove.current?.id === id) void lastMove.current.done.then((taken) => taken && tell(text))
    else tell(text)
  }

  /** The columns around a card, its own among them (`at`), that one's cards, and the card's place among them (`i`). */
  function whereIs(card: Card) {
    const columns = around(card)
    const at = columns.findIndex((column) => column.status === card.status)
    const list = columns[at]?.cards ?? []
    return { columns, at, list, i: list.findIndex((c) => c.id === card.id) }
  }

  /** One step of a card from the keyboard: up or down its column (with Position), left or right a column. */
  function step(card: Card, key: string) {
    const { columns, at, list, i } = whereIs(card)
    if (key === "ArrowUp" || key === "ArrowDown") {
      const beforeId = key === "ArrowUp" ? list[i - 1]?.id : i + 1 < list.length ? (list[i + 2]?.id ?? null) : undefined
      if (beforeId === undefined) return
      follow(card, card.status, moveCard(card, card.status, beforeId), t(key === "ArrowUp" ? "movedUp" : "movedDown", { title: card.title }))
      return
    }
    const target = columns[at + (key === "ArrowLeft" ? -1 : 1)]?.status
    if (target === undefined) return
    follow(card, target, moveCard(card, target), t("moved", { title: card.title, status: target || t("noStatus") }))
  }

  /** Puts a picked-up card back where it was picked up. */
  function putBack(card: Card, from: Card) {
    const back = t("putBack", { title: card.title, status: from.status || t("noStatus") })
    if (card.status === from.status && card.position === from.position && card.lane === from.lane) return tellPlace(card, back)
    follow(card, from.status, place(card, from.status, from.position, from.lane), back)
  }

  /** The focus goes up or down a column, to its ends, or to the next column that has cards. */
  function goFrom(card: Card, key: string) {
    const { columns, at, list, i } = whereIs(card)
    let to: Card | undefined
    if (key === "ArrowUp") to = list[i - 1]
    else if (key === "ArrowDown") to = list[i + 1]
    else if (key === "Home") to = list[0]
    else if (key === "End") to = list[list.length - 1]
    else {
      const beside = (key === "ArrowLeft" ? columns.slice(0, at).reverse() : columns.slice(at + 1)).find((column) => column.cards.length > 0)?.cards
      to = beside?.[Math.min(i, beside.length - 1)]
    }
    if (to) focusCard(to.id)
  }

  function onCardKey(e: KeyboardEvent, card: Card) {
    const arrow = ARROWS.includes(e.key)
    // A card picked up: the arrow keys move it, Space or Enter drops it, Escape puts it back.
    if (grabbed?.id === card.id) {
      if (arrow) step(card, e.key)
      else if (e.key === " " || e.key === "Enter") {
        setPicked(null)
        tellPlace(card, t("dropped", { title: card.title, status: card.status || t("noStatus") }))
      } else if (e.key === "Escape") {
        setPicked(null)
        putBack(card, grabbed)
      } else return
    } else if (e.key === "Enter") openCard(card)
    else if (e.key === " ") {
      setPicked({ from: card, status: card.status })
      tell(t("pickedUp", { title: card.title }))
    } else if (arrow && e.altKey) step(card, e.key)
    else if (arrow || e.key === "Home" || e.key === "End") goFrom(card, e.key)
    else return
    e.preventDefault()
  }

  /** What the keyboard needs of a card: its place in the Tab order (`stop`: its column's), its element, its keys. */
  const keyProps = (card: Card, stop: boolean) => ({
    tabIndex: stop ? 0 : -1,
    ref: (el: HTMLDivElement | null) => {
      if (el) {
        cardRefs.current.set(card.id, el)
        if (focusTarget === card.id) {
          el.focus()
          setFocusTarget(null)
        }
      }
      else cardRefs.current.delete(card.id)
    },
    onKeyDown: (e: KeyboardEvent) => onCardKey(e, card),
    onFocus: () => {
      setFocusedId(card.id)
      if (picked && grabbed?.id !== card.id) setPicked(null)
    },
    "data-grabbed": grabbed?.id === card.id ? "" : undefined,
  })

  return { focusTarget, tabStop, comeBack, follow, keyProps }
}
