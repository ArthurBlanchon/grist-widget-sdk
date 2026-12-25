/**
 * `defineGristWidget()`: a widget's whole declaration in one typed value.
 * Everything else reads it: `widget.useGrist()` types the mapped records and
 * the writes from it, `mountGristWidget()` takes the access level, the
 * columns and the title from it, and the tests map its columns.
 *
 * ```ts
 * export const widget = defineGristWidget({
 *   title: "Tasks",
 *   requiredAccess: "full",
 *   columns: [{ name: "Title", type: "Text" }, { name: "Done", type: "Bool" }],
 * })
 *
 * const w = widget.useGrist()   // w.mappedRecord: { id; Title: string | null; Done: boolean | null } | null
 * await w.updateRecord({ Done: true })
 * ```
 */

import type { GristMappedCells, GristMappedRow } from "./runtime/cells"
import type { GristRowRecord } from "./types"
import { checkOptionsVersioning } from "./runtime/options-version"
import { checkColumnNames, type GristRow } from "./runtime/rows"
import { useGrist, type FetchRowsOptions, type UseGristOptions, type UseGristResult } from "./use-grist"

/** What a widget declares: `UseGristOptions`, plus its title, description and where to report a problem. */
export type GristWidgetDefinition = UseGristOptions & {
  /** The widget's name: the page's title, and its manifest's. */
  title?: string
  /** One sentence: the page's description, and its manifest's. */
  description?: string
  /**
   * Where a person reports a problem with the widget (an http or https URL,
   * such as a prefilled issue form). `mountGristWidget()` links it when a
   * write fails and when the widget stops working. Nothing is sent anywhere:
   * the person opens the link, and writes what they choose.
   */
  reportUrl?: string
  /**
   * The languages the widget is written in, as language tags (`["en", "fr"]`),
   * the one it falls back to first. The SDK's own screens and alerts speak
   * the first of the person's browser languages listed here that the SDK
   * speaks (English and French), so they match the widget. Defaults to
   * `["en"]`.
   */
  languages?: readonly string[]
}

/** What describes a widget rather than configures it: its title, description, report URL and languages. */
export type GristWidgetMetadata = { title?: string; description?: string; reportUrl?: string; languages?: readonly string[] }

/** The widget's mapped record type, from its declaration. */
export type GristWidgetRow<W> = W extends { readonly definition: infer D extends GristWidgetDefinition } ? MappedRow<D> : never

type MappedRow<D extends GristWidgetDefinition> = D extends { cells: true } ? GristMappedCells<D> : GristMappedRow<D>

/** `useGrist()` for a widget that reads cells: every row is `{ id, cells }`. */
type CellsResult<D extends GristWidgetDefinition> = Omit<UseGristResult<GristRowRecord, GristMappedCells<D>>, "record" | "records" | "fetchRows"> & {
  record: GristRow | null
  records: GristRow[] | null
  fetchRows: (tableId?: string | null, options?: Pick<FetchRowsOptions, "order">) => Promise<GristRow[]>
}

/** Refuses a column declared as `id` or `cells`, which are the mapped record's own. */
type OwnNames<D> = D extends { cells: true; columns: readonly (infer C)[] }
  ? [Extract<C, "id" | "cells" | { name: "id" | "cells" }>] extends [never]
    ? unknown
    : { columns: 'A column can\'t be declared as "id" or "cells": the mapped record has its own.' }
  : unknown

/** A declared widget. Pass it to `mountGristWidget()` (as `widget`, exported from `src/app/App.tsx`). */
export type GristWidget<D extends GristWidgetDefinition = GristWidgetDefinition> = {
  /** The declaration, as written. */
  readonly definition: D
  /** What the widget asks Grist for: the declaration without its title, description and report URL. */
  readonly options: UseGristOptions
  readonly metadata: GristWidgetMetadata
  /**
   * `useGrist()`, typed from the declaration: `mappedRecord`, `mappedRecords`,
   * `mapBack`, `updateRecord` and `addRecord` use the declared names and the
   * value each declared type gives. A hook: call it in a component.
   */
  useGrist: () => D extends { cells: true } ? CellsResult<D> : UseGristResult<GristRowRecord, GristMappedRow<D>>
}

/**
 * Declares a widget. The `const` type parameter keeps the column names and
 * types literal, so the mapped record is typed with no annotation, no
 * `as const` and no generics.
 */
export function defineGristWidget<const D extends GristWidgetDefinition>(definition: D & OwnNames<D>): GristWidget<D> {
  const { title, description, reportUrl, languages, ...options } = definition
  checkOptionsVersioning(options)
  checkColumnNames(options)
  const metadata: GristWidgetMetadata = { title, description }
  if (reportUrl !== undefined) metadata.reportUrl = reportUrl
  if (languages !== undefined) metadata.languages = languages
  return {
    definition,
    options,
    metadata,
    // The hook is one; with `cells`, the runtime gives it other rows.
    useGrist: useGrist as unknown as GristWidget<D>["useGrist"],
  }
}

/** True for a declared widget (as opposed to plain `GRIST_OPTIONS`). */
export function isGristWidget(value: unknown): value is GristWidget {
  return typeof value === "object" && value !== null && "definition" in value && "useGrist" in value
}
