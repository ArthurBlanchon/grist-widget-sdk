/**
 * grist-widget-sdk: React hooks for Grist custom widgets.
 *
 * A widget is `mountGristWidget()` (from `grist-widget-sdk/app`) plus
 * components that call `useGrist()`:
 *
 * ```tsx
 * export const widget = defineGristWidget({
 *   requiredAccess: "full",
 *   columns: [{ name: "Title", type: "Text" }, { name: "Done", type: "Bool" }],
 * })
 *
 * export default function App() {
 *   const w = widget.useGrist()
 *   if (!w.mappedRecord) return <p>Select a row.</p>
 *   const { Title, Done } = w.mappedRecord
 *   return <button onClick={() => w.updateRecord({ Done: !Done })}>{Title}</button>
 * }
 * ```
 *
 * Widget code reads Grist only through these hooks, never the `grist` global.
 */

// The widget's declaration
export {
  defineGristWidget,
  type GristWidget,
  type GristWidgetDefinition,
  type GristWidgetMetadata,
  type GristWidgetRow,
} from "./define-widget"

// Connection, data and writes
export {
  useGrist,
  useGristOptional,
  type FetchRows,
  type FetchRowsOptions,
  type GristColumnInfo,
  type GristRecordPatch,
  type GristTheme,
  type GristWidgetActionStatus,
  type GristWidgetMode,
  type GristWidgetStatus,
  type ListColumnsOptions,
  type ListTablesOptions,
  type UseGristOptions,
  type UseGristResult,
} from "./use-grist"
export { GristWidgetProvider, type GristWidgetProviderProps } from "./components/grist-widget-provider"
export { GristBoundary, type GristBoundaryProps } from "./components/grist-boundary"
export type { GristSdkAlertKind } from "./helpers/grist-sdk-alerts"
export type { ValidateColumnMappingsResult } from "./helpers/grist-mappings"

// The document's schema and sample rows (full access)
export {
  useGristSchema,
  type GristColumnExcludeContext,
  type GristSchemaTableView,
  type ReplicaDocumentJsonOptions,
  type UseGristSchemaOptions,
  type UseGristSchemaResult,
} from "./use-grist-schema"

// The page's title and meta tags (deprecated: mountGristWidget() sets them)
export { useWidgetMetadata, type UseWidgetMetadataInput } from "./use-widget-metadata"

// Cells
export { tableDataToRows, type GristColumnarTable } from "./helpers/grist-table-data"
export type { GristNoiseColumnsOptions } from "./helpers/grist-columns-filters"
export {
  decodeGristValue,
  encodeGristValue,
  isGristCellError,
  type GristDecodedValue,
  type GristEncodedError,
} from "./helpers/grist-value-codec"
export { normalizeGristChoiceListEntries, type GristChoiceListEntry } from "./helpers/grist-widget-options"
export { resolveGristFormulaKind } from "./helpers/grist-schema-formula"

// Options that evolve: defineGristWidget({ optionsVersion, migrate })
export type { MigrateWidgetOptions } from "./runtime/options-version"
// A widget's demo data (src/app/demo.ts), for its demo page and real-Grist check
export type { GristWidgetDemo, GristWidgetDemoColumnType } from "./demo"

// The widget's own words, in the language its declaration and the browser give
export { defineMessages, useMessages, type GristMessage, type GristMessages, type GristPluralMessage, type GristTranslate } from "./messages"
export { useWidgetLanguage } from "./chrome-messages"

// Links and sources from data: http(s) only
export { httpUrl } from "./helpers/http-url"
export { cellText } from "./helpers/cell-text"

// Attachments
export { extractGristAttachmentId, extractGristAttachmentIdsFromCell } from "./helpers/grist-attachment-download"
export type { GristFetchedAttachmentBlob } from "./helpers/grist-attachment-download"
export {
  gristAttachmentCellValue,
  gristAttachmentCellValues,
  mergeGristAttachmentCellValue,
  type GristAttachmentUploadResult,
  type GristEncodedAttachmentList,
} from "./helpers/grist-attachment-upload"

// User actions for `applyActions` are in `grist-widget-sdk/actions`
export type { GristUserActionTuple } from "./helpers/grist-user-actions"

// Typed reads: each mapped cell checked against its declared type
export {
  checkGristCell,
  encodeGristCell,
  type GristCellCheck,
  type GristCellIssue,
  type GristMappedRow,
  type StandardSchema,
} from "./runtime/cells"
export type { GristApi } from "./runtime/api"

// A write that didn't happen, and why
export { GristWriteError, type GristWriteCell } from "./runtime/write-door"

// A cell: what it holds, its plain value, and its text as Grist writes it
export { readGristCell, type GristCell } from "./helpers/grist-cell"
export { gristCellValue, type GristRow } from "./runtime/rows"
export { gristCellText, type GristTextColumn } from "./helpers/grist-cell-text"

// What a person types for a cell, read as Grist reads it
export {
  gristInputText,
  parseGristInput,
  type GristDocumentSettings,
  type GristInputColumn,
  type GristInputIssue,
  type GristInputResult,
} from "./helpers/grist-input"

// Grist's data shapes
export type {
  GristApplyUserActionsOptions,
  GristColumnsToMap,
  GristColumnToMap,
  GristCursorPos,
  GristDocumentMode,
  GristFetchSelectedOptions,
  GristFormulaKind,
  GristMinimalRecord,
  GristReadyOptions,
  GristReplicaColumn,
  GristReplicaDocument,
  GristReplicaRow,
  GristReplicaSelection,
  GristReplicaTable,
  GristRequiredAccess,
  GristRowRecord,
  GristSeenRow,
  GristTableNewRecord,
  GristTableOperations,
  GristTableOpOptions,
  GristTableUpdateRecord,
  GristTableUpsertOptions,
  GristTableUpsertRecord,
  GristUpdateOptions,
  GristWidgetColumnMap,
  GristWidgetConfiguration,
  GristWidgetInteraction,
  GristWidgetLinkingInfo,
} from "./types"
