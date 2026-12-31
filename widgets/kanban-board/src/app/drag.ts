import { useState, type DragEvent, type MouseEvent } from "react"

import type { Card } from "./card"

/** Where a dragged card would land: its column, and the card it goes before (null: the end). */
type DropAt = { status: string; lane: string | null; beforeId: number | null }

/** Cards dragged to another column, or before another card when the board keeps an order (`hasPosition`). */
export function useDrag(hasPosition: boolean, moveCard: (card: Card, status: string, beforeId: number | null, lane: string | null) => unknown) {
  // The card as it was when it was taken: what someone else makes of it meanwhile isn't what the hand moves.
  const [dragged, setDragged] = useState<Card | null>(null)
  const [dropAt, setDropAt] = useState<DropAt | null>(null)
  const endDrag = () => {
    setDragged(null)
    setDropAt(null)
  }
  /** Where in this column, in this lane, the dragged card would land. */
  const landing = (status: string, lane: string | null) => (dropAt?.status === status && dropAt.lane === lane ? dropAt : null)

  /** Another lane than the dragged card's: it takes no card, a card moves within its lane. */
  const away = (lane: string | null) => dragged !== null && lane !== null && dragged.lane !== lane

  /** A column, in a lane: a drop target, for a card of that lane. */
  const dropProps = (status: string, lane: string | null) => ({
    // The mouse moves with no button pressed: a drag whose end was lost, its card gone from the page, is over.
    onMouseMove: (e: MouseEvent) => {
      if (!e.buttons) endDrag()
    },
    onDragOver: (e: DragEvent) => {
      if (away(lane)) return
      e.preventDefault()
      if (e.dataTransfer) e.dataTransfer.dropEffect = "move"
      // Over the column but no card: its end.
      const at = landing(status, lane)
      if (!at || (e.target === e.currentTarget && at.beforeId !== null)) setDropAt({ status, lane, beforeId: null })
    },
    onDragLeave: (e: DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropAt(null)
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault()
      const beforeId = landing(status, lane)?.beforeId ?? null
      const taken = away(lane) ? null : dragged
      endDrag()
      if (taken) void moveCard(taken, status, beforeId, lane)
    },
  })

  /** A card, among those its column shows: it is dragged, and with a Position column, another is dropped before or after it. */
  const dragProps = (card: Card, status: string, lane: string | null, shown: readonly Card[]) => ({
    draggable: true,
    onDragStart: (e: DragEvent) => {
      setDragged(card)
      // A drag carries data, or Chrome on Android doesn't start it.
      e.dataTransfer?.setData("text/plain", card.title)
      if (e.dataTransfer) e.dataTransfer.effectAllowed = "move"
    },
    onDragEnd: endDrag,
    onDragOver: (e: DragEvent) => {
      if (!hasPosition || away(lane)) return
      e.preventDefault()
      e.stopPropagation()
      if (card.id === dragged?.id) return
      // The upper half puts the dragged card before this one; the lower, after it
      // (before the next card that isn't the dragged one).
      const box = e.currentTarget.getBoundingClientRect()
      const before = e.clientY < box.top + box.height / 2
      const rest = shown.filter((c) => c.id !== dragged?.id)
      const beforeId = before ? card.id : (rest[rest.findIndex((c) => c.id === card.id) + 1]?.id ?? null)
      const at = landing(status, lane)
      if (!at || at.beforeId !== beforeId) setDropAt({ status, lane, beforeId })
    },
  })

  /** The card the drop line goes before, null at the column's end, undefined for no line: without an order, a card stays where it is in its column. */
  const dropLine = (status: string, lane: string | null, shown: readonly Card[]) => {
    const at = dragged && !away(lane) && landing(status, lane)
    return at && (hasPosition || shown.every((c) => c.id !== dragged.id)) ? at.beforeId : undefined
  }

  return { dragged, dropProps, dragProps, dropLine }
}
