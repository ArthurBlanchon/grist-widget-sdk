import { useCallback, useState } from "react"

/**
 * How a person looks at the board (#168): a search, a filter on one field's
 * values, and the columns they folded. Kept in their own browser, per table,
 * never in the widget's options: one person's view doesn't change anyone
 * else's board. `folded` holds while the board opens on the same columns (`from`).
 */
export type View = { search: string; filter: { colId: string; values: string[] } | null; folded: { from: string[]; now: string[] } | null }

export const NO_VIEW: View = { search: "", filter: null, folded: null }

const texts = (saved: unknown): string[] | null => (Array.isArray(saved) ? saved.filter((v) => typeof v === "string") : null)

const storageKey = (tableId: string) => `grist-widgets/kanban-board/view/${tableId}`

function read(tableId: string | null): View {
  if (!tableId) return NO_VIEW
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(storageKey(tableId)) ?? "null")
    if (!parsed || typeof parsed !== "object") return NO_VIEW
    const { search, filter, folded } = parsed as Partial<View>
    const values = filter && typeof filter.colId === "string" ? texts(filter.values) : null
    const [from, now] = [texts(folded?.from), texts(folded?.now)]
    return { search: typeof search === "string" ? search : "", filter: values && filter ? { colId: filter.colId, values } : null, folded: from && now ? { from, now } : null }
  } catch {
    // No storage (saved in the document, a private window, blocked site data): nothing remembered.
    return NO_VIEW
  }
}

function write(tableId: string | null, view: View) {
  if (!tableId) return
  try {
    if (view.search || view.filter || view.folded) localStorage.setItem(storageKey(tableId), JSON.stringify(view))
    else localStorage.removeItem(storageKey(tableId))
  } catch {
    // Not remembered: the view still applies until the widget closes.
  }
}

/** The person's view of this table's board, read from their browser and written back on each change. */
export function useRememberedView(tableId: string | null): [View, (view: View) => void] {
  const [state, setState] = useState(() => ({ tableId, view: read(tableId) }))
  // Another table: its own view, read once.
  if (state.tableId !== tableId) setState({ tableId, view: read(tableId) })
  const set = useCallback(
    (view: View) => {
      setState({ tableId, view })
      write(tableId, view)
    },
    [tableId],
  )
  return [state.tableId === tableId ? state.view : read(tableId), set]
}

/** The columns folded on this person's board: theirs, or those it opens on (`from`) until they fold one, and again once those change. */
export const foldedIn = ({ folded }: View, from: readonly string[]): readonly string[] => (folded && String(folded.from) === String(from) ? folded.now : from)

/** Text as a search compares it: lower case, without accents. */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()
}
