/**
 * What a widget that only reads is told of its columns. Below full access
 * Grist gives their ids alone. The write that keeps its columns, saves it or
 * installs a version has full access, for that write (app/first-screen.tsx,
 * and app/saved.ts for a widget that asks for its columns): it keeps the labels, types and number formats of the
 * mapped columns with the widget's options, and `listColumns()` gives them
 * back. Others can read a widget's options: what is left out, and why, is in
 * ADR 0017.
 */
import { gristDocumentSettings, readDocumentSettings } from "../helpers/grist-input"
import { parseGristWidgetOptionsCell } from "../helpers/grist-widget-options"
import type { GristWidgetColumnMap } from "../types"
import type { GristColumnInfo } from "./api"
import { COLUMNS_KEY } from "./options-version"
import type { GristColumnarTable } from "./rows"

type Held = Record<string, unknown> | null | undefined

/** Gives a widget's options with its mapped columns, each by its row in `_grist_Tables_column`, as they are now. Needs full access. */
export async function columnKeeper(): Promise<(options: Held, mapping: Held) => Record<string, unknown>> {
  const read = (id: string): Promise<GristColumnarTable> => grist.docApi.fetchTable(id).catch(() => ({}))
  const [tables, columns, on, rules, forms] = await Promise.all([read("_grist_Tables"), read("_grist_Tables_column"), read("_grist_ACLResources"), read("_grist_ACLRules"), read("_grist_Shares"), readDocumentSettings(grist.docApi)])
  // A form's link opens the options too, until it is unpublished.
  const published = forms.id?.some((_, i) => parseGristWidgetOptionsCell(forms.options?.[i])?.publish !== false) ?? true
  // What the rules can hide, whoever they are for: a table, and its columns. Everything for someone who isn't shown the rules nor the forms: Grist gives them no resource, where every document has one.
  const hidden = published || !on.id?.length || !rules.id ? [["*", ""]] : rules.id.flatMap((_, i) => {
    const at = on.id!.indexOf(rules.resource![i])
    return /^none$|-\w*R/.test(String(rules.permissionsText![i])) ? [[String(on.tableId![at]), String(on.colIds![at])]] : []
  })
  const keep = (row: unknown) => {
    const [colId, parentId, label, type, settings] = ["colId", "parentId", "label", "type", "widgetOptions"].map((name) => columns[name]?.[columns.id!.indexOf(row)])
    const tableId = tables.tableId?.[tables.id!.indexOf(parentId)]
    if (!/^(Numeric|Int|Any)$/.test(String(type)) || hidden.some(([table, ids]) => table === "*" || (table === tableId && (ids === "*" || ids!.split(",").includes(String(colId)))))) return []
    const { numMode, currency, decimals, maxDecimals, numSign } = parseGristWidgetOptionsCell(settings) ?? {}
    // The document's currency for a column that names none: a page that the document holds can't read it.
    const format = { numMode, currency: numMode === "currency" ? currency || gristDocumentSettings()?.currency : undefined, decimals, maxDecimals, numSign }
    return [[`${tableId}.${colId}`, { label, type, widgetOptions: format }]]
  }
  return (options, mapping) => ({ ...options, [COLUMNS_KEY]: Object.fromEntries(Object.values(mapping ?? {}).flat().flatMap(keep)) })
}

const isColumn = (kept: unknown): kept is Required<Pick<GristColumnInfo, "label" | "type" | "widgetOptions">> => {
  const { label, type, widgetOptions: format } = (kept ?? {}) as GristColumnInfo
  return typeof label === "string" && typeof type === "string" && typeof format === "object" && format !== null && (format.numMode !== "currency" || /^[A-Z]{3}$/.test(String(format.currency)))
}

/** Those of them that are still mapped, under the same id in the same table. A damaged one is left out. */
export function keptColumns(kept: unknown, tableId: string, mappings: GristWidgetColumnMap | null): GristColumnInfo[] {
  return Object.values(mappings ?? {}).flat().flatMap((colId) => {
    const column = (kept as Record<string, unknown> | null)?.[`${tableId}.${colId}`]
    return isColumn(column) ? [{ colId: colId!, label: column.label, type: column.type, widgetOptions: column.widgetOptions }] : []
  })
}
