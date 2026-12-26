import { useCallback, useEffect, useRef, type ReactNode } from "react"

import { defaultRangeExtractor, useVirtualizer, type Range } from "@tanstack/react-virtual"

/** Cards a column renders in full; past them, only those in view and those kept (#169). */
export const VIRTUALIZE_AFTER = 50
/** A card's height before it is measured, and the list's gap and padding (gap-2, p-2), in pixels: the virtualizer's arithmetic, not a style. */
const ESTIMATE = 96
const GAP = 8
/** Cards rendered while the list has no height yet (a hidden frame): the first ones, and those kept. */
const UNMEASURED = 10

type Props<T extends { id: number }> = {
  items: readonly T[]
  /** Items always rendered wherever they are: the selected card, the column's Tab stop, a card the keyboard goes to. */
  keep: readonly number[]
  render: (item: T, index: number) => ReactNode
  /** After the cards: the drop line at the column's end, or "No cards". */
  after?: ReactNode
  /** Without a height of its own (a lane's row), a long list is held to one. */
  bounded?: boolean
  /** The card selected in Grist: a long list scrolls it into view when the selection changes. */
  scrollToId?: number | null
}

/** A column's cards: every one up to 50; past them, a list that renders the cards in view as it scrolls. */
export function CardList<T extends { id: number }>(props: Props<T>) {
  if (props.items.length <= VIRTUALIZE_AFTER)
    return (
      // The padding is inside what scrolls, so a card's ring isn't cut.
      <ul className="flex min-h-16 flex-col gap-2 overflow-y-auto p-2">
        {props.items.map((item, i) => (
          <li key={item.id} className="relative flex flex-col gap-2">
            {props.render(item, i)}
          </li>
        ))}
        {props.after}
      </ul>
    )
  return <VirtualList {...props} />
}

function VirtualList<T extends { id: number }>({ items, keep, render, after, bounded, scrollToId }: Props<T>) {
  const scroller = useRef<HTMLDivElement>(null)
  const kept = keep.map((id) => items.findIndex((item) => item.id === id)).filter((i) => i >= 0)
  const keptKey = kept.join(",")
  const rangeExtractor = useCallback(
    (range: Range) => [...new Set([...defaultRangeExtractor(range), ...kept])].sort((a, b) => a - b),
    // keptKey stands for the kept indexes.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [keptKey],
  )
  // TanStack Virtual's functions change on each render, so the hooks lint warns that they can't be memoized: none is.
  // oxlint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => ESTIMATE,
    gap: GAP,
    paddingStart: GAP,
    paddingEnd: GAP,
    scrollPaddingStart: GAP,
    scrollPaddingEnd: GAP,
    overscan: 4,
    getItemKey: (i) => items[i]!.id,
    rangeExtractor,
    // A frame not laid out (hidden, or a test's jsdom) measures 0: the estimate holds until it is.
    measureElement: (el) => el.getBoundingClientRect().height || ESTIMATE,
  })
  // A card selected in Grist (from another section, or after a move) comes into view, if it isn't already.
  const selected = scrollToId == null ? -1 : items.findIndex((item) => item.id === scrollToId)
  useEffect(() => {
    if (selected >= 0) virtualizer.scrollToIndex(selected, { align: "auto" })
    // Only when the selection changes: a list that scrolls on its own isn't pulled back to it.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollToId])

  // No height to fill yet, the virtualizer renders nothing: the first cards and those kept stand in, at their estimated places.
  const measured = virtualizer.getVirtualItems()
  const rows =
    measured.length > 0 || items.length === 0
      ? measured
      : rangeExtractor({ startIndex: 0, endIndex: Math.min(UNMEASURED, items.length) - 1, overscan: 0, count: items.length }).map((index) => ({
          index,
          key: items[index]!.id,
          start: GAP + index * (ESTIMATE + GAP),
        }))
  return (
    <div ref={scroller} data-virtual-scroll="" className={`${bounded ? "max-h-96 " : ""}min-h-16 overflow-y-auto`}>
      {/* The list's height and each card's place come from the virtualizer: computed sizes, not styles. */}
      <ul className="relative" style={{ height: virtualizer.getTotalSize() }}>
        {rows.map((row) => (
          <li
            key={row.key}
            data-index={row.index}
            // The list holds only the cards in view: each says its place among all of them.
            aria-setsize={items.length}
            aria-posinset={row.index + 1}
            ref={virtualizer.measureElement}
            className="absolute inset-x-2 top-0 flex flex-col gap-2"
            style={{ transform: `translateY(${row.start}px)` }}
          >
            {render(items[row.index]!, row.index)}
          </li>
        ))}
      </ul>
      {after ? <ul className="flex flex-col gap-2 px-2 pb-2">{after}</ul> : null}
    </div>
  )
}
