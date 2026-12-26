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

  // The card picked up from the keyboard (Space), and where it was, to put it back (Escape).
  const [grabbed, setGrabbed] = useState<{ id: number; status: string; position: number | null; lane: string } | null>(null)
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

  /** The focus goes back with a card Grist refused to move; from a collapsed column, which shows none, the page has it. */
  function comeBack(card: Card) {
    if ([cardRefs.current.get(card.id), document.body].includes(document.activeElement as HTMLElement)) focusAfterMove.current = { id: card.id, status: card.status }
  }

  /** After a move from the keyboard, if there is one: the focus goes to the card in `status`, and once Grist has taken it, the move is told; a refused one shows its error. */
  function follow({ id }: Card, status: string, done: Promise<boolean> | null, text: string) {
    if (!done) return
    focusAfterMove.current = { id, status }
    lastMove.current = { id, done }
    void done.then((taken) => taken && tell(text)).then(() => {
      if (lastMove.current?.done === done) lastMove.current = null
    })
  }

  /** Tells where a card was left: at once, or once Grist has taken the move that brought it there. */
  function tellPlace({ id }: Card, text: string) {
    if (lastMove.current?.id === id) void lastMove.current.done.then((taken) => taken && tell(text))
    else tell(text)
  }

  /** One step of a card from the keyboard: up or down its column (with Position), left or right a column. */
  function step(card: Card, key: string) {
    const columns = around(card)
    const at = columns.findIndex((column) => column.status === card.status)
    if (key === "ArrowUp" || key === "ArrowDown") {
      const list = columns[at]?.cards ?? []
      const i = list.findIndex((c) => c.id === card.id)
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
  function putBack(card: Card, from: { status: string; position: number | null; lane: string }) {
    focusAfterMove.current = { id: card.id, status: from.status }
    const back = t("putBack", { title: card.title, status: from.status || t("noStatus") })
    if (card.status === from.status && card.position === from.position && card.lane === from.lane) return tellPlace(card, back)
    follow(card, from.status, place(card, from.status, from.position, from.lane), back)
  }

  function onCardKey(e: KeyboardEvent, card: Card) {
    // A card picked up: the arrow keys move it, Space or Enter drops it, Escape puts it back.
    if (grabbed?.id === card.id) {
      if (ARROWS.includes(e.key)) step(card, e.key)
      else if (e.key === " " || e.key === "Enter") {
        setGrabbed(null)
        tellPlace(card, t("dropped", { title: card.title, status: card.status || t("noStatus") }))
      } else if (e.key === "Escape") {
        setGrabbed(null)
        putBack(card, grabbed)
      } else return
      e.preventDefault()
      return
    }
    if (e.key === "Enter") {
      e.preventDefault()
      openCard(card)
      return
    }
    if (e.key === " ") {
      e.preventDefault()
      setGrabbed({ id: card.id, status: card.status, position: card.position, lane: card.lane })
      tell(t("pickedUp", { title: card.title }))
      return
    }
    // Alt with an arrow key: the card moves at once.
    if (e.altKey && ARROWS.includes(e.key)) {
      e.preventDefault()
      step(card, e.key)
      return
    }
    // The arrow keys, Home and End: the focus goes from card to card, one Tab stop per column.
    const columns = around(card)
    const at = columns.findIndex((column) => column.status === card.status)
    const list = columns[at]?.cards ?? []
    const i = list.findIndex((c) => c.id === card.id)
    let target: number | undefined
    if (e.key === "ArrowUp") target = list[i - 1]?.id
    else if (e.key === "ArrowDown") target = list[i + 1]?.id
    else if (e.key === "Home") target = list[0]?.id
    else if (e.key === "End") target = list[list.length - 1]?.id
    else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      const beside = (e.key === "ArrowLeft" ? columns.slice(0, at).reverse() : columns.slice(at + 1)).find((column) => column.cards.length > 0)?.cards
      target = beside?.[Math.min(i, beside.length - 1)]?.id
    } else return
    e.preventDefault()
    if (target !== undefined) focusCard(target)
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
      if (grabbed && grabbed.id !== card.id) setGrabbed(null)
    },
    "data-grabbed": grabbed?.id === card.id ? "" : undefined,
  })

  return { focusTarget, tabStop, comeBack, keyProps }
}
