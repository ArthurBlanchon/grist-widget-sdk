/**
 * What a widget that only reads is told of its columns. Below full access
 * Grist gives their ids alone. The write that keeps its columns, saves it or
 * installs a version has full access, for that write (app/saved.ts,
 * app/first-screen.tsx): it keeps the mapped columns' labels, types and number
 * formats with the widget's options, and `listColumns()` gives them back.
 */
import { gristDocumentSettings, readDocumentSettings } from "../helpers/grist-input"
import { parseGristWidgetOptionsCell } from "../helpers/grist-widget-options"
import type { GristWidgetColumnMap } from "../types"
import type { GristColumnInfo } from "./api"
import { COLUMNS_KEY } from "./options-version"
import type { GristColumnarTable } from "./rows"

type Held = Record<string, unknown> | null | undefined

/** Gives a widget's options with its mapped columns, each by its row in `_grist_Tables_column`, as they are now. Needs full access. */
export async function columnKeeper(table: GristColumnarTable | Promise<GristColumnarTable> = grist.docApi.fetchTable("_grist_Tables_column")): Promise<(options: Held, mapping: Held) => Record<string, unknown>> {
  const [columns] = await Promise.all([table, readDocumentSettings(grist.docApi)])
  const keep = (row: unknown) => {
    const [colId, label, type, settings] = [columns.colId, columns.label, columns.type, columns.widgetOptions].map((cells) => cells?.[columns.id!.indexOf(row)])
    // The access rules hide it from this person.
    if (!colId) return []
    const { numMode, currency, decimals, maxDecimals, numSign } = parseGristWidgetOptionsCell(settings) ?? {}
    // The document's currency for a column that names none: a page that the document holds can't read it.
    const format = { numMode, currency: numMode === "currency" ? currency || gristDocumentSettings()?.currency : undefined, decimals, maxDecimals, numSign }
    return [[colId, { label, type, widgetOptions: format }]]
  }
  return (options, mapping) => ({ ...options, [COLUMNS_KEY]: Object.fromEntries(Object.values(mapping ?? {}).flat().flatMap(keep)) })
}

const isColumn = (kept: unknown): kept is Required<Pick<GristColumnInfo, "label" | "type" | "widgetOptions">> => {
  const { label, type, widgetOptions: format } = (kept ?? {}) as GristColumnInfo
  return typeof label === "string" && typeof type === "string" && typeof format === "object" && format !== null && (format.numMode !== "currency" || /^[A-Z]{3}$/.test(String(format.currency)))
}

/** Those of them that are still mapped under the same id. A damaged one is left out. */
export function keptColumns(kept: unknown, mappings: GristWidgetColumnMap | null): GristColumnInfo[] {
  return Object.values(mappings ?? {}).flat().flatMap((colId) => {
    const column = (kept as Record<string, unknown> | null)?.[colId!]
    return isColumn(column) ? [{ colId: colId!, label: column.label, type: column.type, widgetOptions: column.widgetOptions }] : []
  })
}
