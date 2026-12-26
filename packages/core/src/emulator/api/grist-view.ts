import { sectionReaders } from "../core/columnar"
import { findRow, getSelectedTable, grantedAccess } from "../core/document"
import type { EventBus } from "../core/event-bus"
import { resolveMappings } from "../core/mappings"
import type { EmulatorDocumentState } from "../core/types"
import type { GristViewImpl } from "./types"

/**
 * `GristView` host implementation.
 *
 * Exposes the section-scoped data API the widget uses through
 * `grist.docApi.fetchSelectedTable()`, `fetchSelectedRecord()` and
 * `setCursorPos()`. Reads from the emulator state, writes to the same state
 * via the action engine where applicable, and emits events on the bus so
 * subscribers (transports, inspector, tests) stay in sync.
 *
 * `fetchSelectedTable` always returns Grist's **columnar** shape: the plugin
 * API makes rows of it (`format: "rows"`), and transports/inline.ts here.
 * The plugin API's other half, decoding the cells unless `keepEncoded`, is
 * done here.
 */
export function createGristViewImpl(state: EmulatorDocumentState, bus: EventBus): GristViewImpl {
  return {
    async fetchSelectedTable(options) {
      requireFullFor(state, options?.includeColumns)
      const { rows } = getSelectedTable(state)
      const readers = sectionReaders(state, getSelectedTable(state), options)
      return onlyMapped(state, { id: rows.map((row) => row.id), ...Object.fromEntries(readers.map(([col, read]) => [col, rows.map(read)])) })
    },

    async fetchSelectedRecord(rowId, options) {
      requireFullFor(state, options?.includeColumns)
      const table = getSelectedTable(state)
      const row = findRow(table, rowId)
      // Grist gives a row that doesn't exist, without a cell.
      const readers = row ? sectionReaders(state, table, options) : []
      return onlyMapped(state, { id: rowId, ...Object.fromEntries(readers.map(([col, read]) => [col, read(row!)])) })
    },

    async allowSelectBy() {
      return state.configuration?.allowSelectBy ?? false
    },

    async setSelectedRows(rowIds) {
      if (!rowIds || rowIds.length === 0) {
        state.selection.rowId = null
      } else {
        state.selection.rowId = rowIds[0]
      }
      bus.emit({
        type: "cursor-change",
        tableId: state.selection.tableId,
        rowId: state.selection.rowId,
      })
    },

    async setCursorPos(cursor) {
      const tableId = state.selection.tableId
      if (typeof cursor.rowId === "number") state.selection.rowId = cursor.rowId
      state.selection.cursor = { ...state.selection.cursor, ...cursor }
      bus.emit({
        type: "cursor-change",
        tableId,
        rowId: state.selection.rowId,
        cursor: state.selection.cursor,
      })
    },
  }
}

/** The columns a section doesn't show take full access, unless the widget maps its columns: it gets those alone. */
function requireFullFor(state: EmulatorDocumentState, columns = "shown") {
  const granted = grantedAccess(state)
  if (columns !== "shown" && granted !== "full" && !(state.configuration?.columns && resolveMappings(state))) throw new Error(`Setting includeColumns to ${columns} requires full access. Current access level is ${granted}`)
}

/**
 * What the section sends, as Grist's `GristViewImpl._visibleColumns` does:
 * once the widget declares columns (even none) and the section has a saved
 * mapping, only the mapped columns, and the row id. A widget that needs the
 * others reads the table itself (`fetchRows(tableId)`, full access).
 */
function onlyMapped<T extends Record<string, unknown>>(state: EmulatorDocumentState, data: T): T {
  const mappings = resolveMappings(state)
  const declared = state.configuration?.columns
  if (!declared || !mappings) return data
  // Only the declared names count, as in Grist's mappedColumns.
  const names = declared.map((c) => (typeof c === "string" ? c : c.name))
  const mapped = new Set(names.flatMap((n) => [mappings[n]].flat()).filter((c): c is string => typeof c === "string"))
  return Object.fromEntries(Object.entries(data).filter(([col]) => col === "id" || mapped.has(col))) as T
}
