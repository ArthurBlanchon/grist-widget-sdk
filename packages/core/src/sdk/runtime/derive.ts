/**
 * What `useGrist()` shows, derived from the runtime state: status, error,
 * column-mapping status, the mapped record, and the access check. Pure
 * functions, so they are tested without React or Grist.
 */

import { chromeAccessLabel } from "../chrome-messages"
import { validateColumnMappings, type ValidateColumnMappingsResult } from "../helpers/grist-mappings"
import type { GristCell } from "../helpers/grist-cell"
import type { GristColumnsToMap, GristRequiredAccess, GristWidgetColumnMap } from "../types"
import { encodeGristCell, nameOf, typeOf } from "./cells"
import { gristCellValue, same } from "./rows"
import type { GristRuntimeState } from "./runtime"

/** The widget's connection to Grist, as `useGrist().status` reports it. */
export type GristWidgetStatus = "booting" | "ready" | "unavailable" | "error"

export const ACCESS_RANK: Record<GristRequiredAccess, number> = { none: 0, "read table": 1, full: 2 }

export function parseAccess(raw: unknown): GristRequiredAccess | null {
  return raw === "none" || raw === "read table" || raw === "full" ? raw : null
}

export function accessLabel(level: GristRequiredAccess): string {
  return chromeAccessLabel(level, "en")
}

/** Grist granted less than the widget declared (Grist reports it with the widget options). */
export function accessDenied(state: GristRuntimeState): boolean {
  return state.grantedAccess !== null && ACCESS_RANK[state.grantedAccess] < ACCESS_RANK[state.declaredAccess]
}

export function deriveStatus(state: GristRuntimeState): GristWidgetStatus {
  switch (state.connection) {
    case "connecting":
      return "booting"
    case "not-embedded":
    case "unavailable":
      return "unavailable"
    case "error":
      return "error"
    case "ready":
      return accessDenied(state) ? "error" : "ready"
  }
}

export function deriveError(state: GristRuntimeState): string | null {
  if (state.connection === "not-embedded") return "This page is not embedded in a Grist document."
  if (state.connection === "unavailable") return "The Grist plugin API (grist-plugin-api.js) did not load."
  if (state.connection === "error") return state.connectionError
  if (state.connection === "ready" && accessDenied(state)) {
    return `Grist granted "${accessLabel(state.grantedAccess!)}"; this widget needs "${accessLabel(state.declaredAccess)}". Set the access level in the Custom widget settings.`
  }
  return null
}

const MAPPINGS_OK: ValidateColumnMappingsResult = Object.freeze({ ok: true, pending: false, missing: [], emptyMultiples: [] }) as ValidateColumnMappingsResult
const MAPPINGS_PENDING: ValidateColumnMappingsResult = Object.freeze({ ok: true, pending: true, missing: [], emptyMultiples: [] }) as ValidateColumnMappingsResult

/** Whether the declared columns are mapped: pending until Grist reports mappings. */
export function deriveColumnMappingStatus(
  columns: GristColumnsToMap | undefined,
  mappings: GristWidgetColumnMap | null
): ValidateColumnMappingsResult {
  if (!columns?.length) return MAPPINGS_OK
  if (mappings === null) return MAPPINGS_PENDING
  return validateColumnMappings(columns, mappings)
}

/** The column, or columns, mapped to a name; the name itself when none is ("constructor" is one like another). */
function realOf(mappings: GristWidgetColumnMap | null, name: string): string | string[] {
  const real = mappings?.[name]
  return (typeof real === "string" && real) || Array.isArray(real) ? real : name
}

/**
 * A logical-name patch as real column ids, for a write, each value encoded
 * for its declared type (`encodeGristCell`: lists, dates, references), so
 * what `mappedRecord` gave can be written back as is. A column mapped to
 * several Grist columns (`allowMultiple`) can't be written back and is
 * reported in `skipped`; a name with no mapping passes through unchanged.
 *
 * With `cells`, the write door encodes (write-door.ts), and such a column
 * takes back the list it gave. A record brings its `cells`: a value left as it
 * was stands for its cell, which says what a null was, hidden or an error.
 */
export function mapBackPatch(
  patch: Record<string, unknown>,
  mappings: GristWidgetColumnMap,
  { columns, cells }: { columns?: GristColumnsToMap; cells?: boolean } = {}
): { fields: Record<string, unknown>; skipped: string[] } {
  const fields: Record<string, unknown> = {}
  const skipped: string[] = []
  const read = cells ? (patch.cells as Record<string, GristCell | GristCell[]> | undefined) : undefined
  for (const [name, value] of Object.entries(patch)) {
    // The row's own, in a record that was read.
    if (value === undefined || (cells && (name === "id" || name === "cells"))) continue
    const real = realOf(mappings, name)
    const values = Array.isArray(real) ? value : [value]
    if (Array.isArray(real) && !(cells && Array.isArray(value) && value.length === real.length)) {
      skipped.push(name)
      continue
    }
    const declared = columns?.find((c) => nameOf(c) === name)
    const type = declared && typeOf(declared)
    for (const [i, id] of [real].flat().entries()) {
      const given = (values as unknown[])[i]
      const was = [read?.[name] ?? []].flat()[i]
      const left = was && same(given, gristCellValue(was, type))
      // The column may be under a second name, which was changed.
      if (left && Object.keys(fields).includes(id)) continue
      fields[id] = left ? was : declared && !cells ? encodeGristCell(type, given) : given
    }
  }
  return { fields, skipped }
}

/** A row's cells by their real column ids, from the widget's own names. */
export const byRealId = <T>(cells: Readonly<Record<string, T | T[]>> | undefined, mappings: GristWidgetColumnMap | null): Record<string, T> =>
  Object.fromEntries(Object.entries(cells ?? {}).flatMap(([name, cell]) => [realOf(mappings, name)].flat().map((id, i) => [id, [cell].flat()[i] as T])))
