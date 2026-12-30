import { parseFind, useRemembered, type Find } from "@shared/grist/find"

/**
 * How a person looks at the board (#168): a search, a filter on one field's
 * values, and the columns they folded. Kept in their own browser, per table,
 * never in the widget's options: one person's view doesn't change anyone
 * else's board. `folded` holds while the board opens on the same columns (`from`).
 */
export type View = Find & { folded: { from: string[]; now: string[] } | null }

const texts = (saved: unknown): string[] | null => (Array.isArray(saved) ? saved.filter((v) => typeof v === "string") : null)

const storageKey = (tableId: string) => `grist-widgets/kanban-board/view/${tableId}`

function parse(saved: unknown): View {
  const { folded } = (saved && typeof saved === "object" ? saved : {}) as Partial<View>
  const [from, now] = [texts(folded?.from), texts(folded?.now)]
  return { ...parseFind(saved), folded: from && now ? { from, now } : null }
}

const blank = (view: View) => !view.search && !view.filters.length && !view.folded

/** The person's view of this table's board, read from their browser and written back on each change. */
export const useRememberedView = (tableId: string | null): [View, (view: View) => void] => useRemembered(tableId ? storageKey(tableId) : null, parse, blank)

/** The columns folded on this person's board: theirs, or those it opens on (`from`) until they fold one, and again once those change. */
export const foldedIn = ({ folded }: View, from: readonly string[]): readonly string[] => (folded && String(folded.from) === String(from) ? folded.now : from)
