/**
 * Grist's event streams, bound once per page.
 *
 * `grist.onRecord`, `onRecords`, `onOptions`, `onNewRecord` and `on("message")`
 * are add-only: there is no `off`. Binding them in every provider (React's
 * StrictMode mounts twice; a widget may remount) would stack handlers for the
 * page's lifetime. Each stream here binds at its first subscriber and fans out
 * to the current ones; a late subscriber gets the last value at once.
 *
 * Records come as cells to read (rows.ts), the section's as a list per column.
 */

import { normalizeWidgetInteraction } from "../helpers/grist-widget-interaction"
import type { GristDocApi, GristWidgetColumnMap, GristWidgetInteraction } from "../types"
import { CELLS } from "./rows"

type Listener<T> = (value: T) => void

export class HostStream<T> {
  private listeners = new Set<Listener<T>>()
  private bound = false
  private has = false
  private last: T | undefined

  constructor(private readonly bind: (emit: (value: T) => void) => void) {}

  subscribe(listener: Listener<T>): () => void {
    this.listeners.add(listener)
    if (!this.bound) {
      this.bound = true
      try {
        this.bind((value) => this.emit(value))
      } catch (err) {
        console.error("[grist-widget-sdk] could not subscribe to a Grist event:", err)
      }
    }
    if (this.has) listener(this.last as T)
    return () => {
      this.listeners.delete(listener)
    }
  }

  peek(): T | undefined {
    return this.last
  }

  /** Tests: deliver a value as if Grist had sent it. */
  emit(value: T): void {
    this.has = true
    this.last = value
    for (const l of [...this.listeners]) l(value)
  }

  /** Tests: forget the binding, so a new `window.grist` binds afresh. */
  reset(): void {
    this.listeners.clear()
    this.bound = false
    this.has = false
    this.last = undefined
  }
}

/** `isNew`: Grist's cursor is on the empty line, there is no record then. */
export type RecordPayload = { record: Record<string, unknown> | null; mappings: GristWidgetColumnMap | null; isNew?: boolean }
export type RecordsPayload = { records: Record<string, unknown[]>; mappings: GristWidgetColumnMap | null }
export type OptionsPayload = { options: Record<string, unknown> | null; interaction: GristWidgetInteraction | null }

const asMappings = (m: unknown) => (m && typeof m === "object" ? (m as GristWidgetColumnMap) : null)

/** @internal The section, as the browser holds it. */
export const sectionView = () => (grist.docApi?.fetchSelectedTable ? grist.docApi : grist) as Required<Pick<GristDocApi, "fetchSelectedTable" | "fetchSelectedRecord">>

export const recordStream = new HostStream<RecordPayload>((emit) => {
  // The row Grist's cursor is on, once it has said it: "new" on the empty line, nothing where there is no line at all
  // (a summary table without a row to show). A row's cells are asked for, and may come once the cursor has left it.
  let on: { rowId: unknown } | undefined
  const show = (rowId: unknown, payload: RecordPayload) => {
    if (!on || on.rowId === rowId) emit(payload)
  }
  grist.onRecord((record, mappings) => show(record?.id, { record, mappings: asMappings(mappings) }), CELLS)
  if (typeof grist.onNewRecord === "function") grist.onNewRecord((mappings) => show("new", { record: null, isNew: true, mappings: asMappings(mappings) }))

  // Grist's RecordNotifier posts `{ tableId, rowId }` on a cursor move. The
  // plugin API's onRecord handles it, but refetching here when the row
  // changes keeps a widget from sticking on its first row if that path is
  // skipped (seen in production iframes). It says nothing of no row at all.
  const fetchSelectedRecord = grist.fetchSelectedRecord ?? grist.docApi?.fetchSelectedRecord
  if (typeof grist.on !== "function" || typeof fetchSelectedRecord !== "function") return
  grist.on("message", async (msg: unknown) => {
    const host = msg as { tableId?: string; rowId?: unknown } | null
    if (!host?.tableId || !("rowId" in host) || on?.rowId === host.rowId) return
    const { rowId } = (on = { rowId: host.rowId })
    // As they are once the row is read: a column may be mapped meanwhile.
    const mappings = () => recordStream.peek()?.mappings ?? null
    if (!rowId) return emit({ record: null, mappings: mappings() })
    if (typeof rowId !== "number") return
    try {
      show(rowId, { record: await fetchSelectedRecord(rowId, CELLS), mappings: mappings() })
    } catch (err) {
      console.error("[grist-widget-sdk] fetchSelectedRecord on a cursor move failed:", err)
    }
  })
})

export const recordsStream = new HostStream<RecordsPayload>((emit) => {
  grist.onRecords((records, mappings) => emit({ records, mappings: asMappings(mappings) }), CELLS)
})

export const optionsStream = new HostStream<OptionsPayload>((emit) => {
  grist.onOptions((options, interaction) =>
    emit({
      options: options ? { ...options } : null,
      interaction: normalizeWidgetInteraction((interaction as GristWidgetInteraction | null) ?? null),
    })
  )
})

/** Grist's host messages (`grist.on("message")`): the theme travels here. */
export const messageStream = new HostStream<unknown>((emit) => {
  if (typeof grist.on !== "function") return
  grist.on("message", (msg: unknown) => emit(msg))
})

export const ALL_STREAMS = [recordStream, recordsStream, optionsStream, messageStream] as const
