/**
 * What `useGrist()` shows, derived from the runtime state: status, error,
 * column-mapping status, the mapped record, and the access check. Pure
 * functions, so they are tested without React or Grist.
 */

import { chromeAccessLabel } from "../chrome-messages"
import { validateColumnMappings, type ValidateColumnMappingsResult } from "../helpers/grist-mappings"
import type { GristCell } from "../helpers/grist-cell"
import type { GristColumnsToMap, GristRequiredAccess, GristWidgetColumnMap } from "../types"
import { nameOf, typeOf } from "./cells"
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
 * A patch under declared names, by real column ids: what the write door
 * takes (write-door.ts), which encodes. A name with no mapping passes through
 * unchanged. A column mapped to several (`allowMultiple`) takes back the list
 * it gave, a value for each; anything else is reported in `skipped`.
 *
 * A record brings its `cells`: a value left as it was stands for its cell,
 * which says what a null was, hidden or an error.
 */
export function mapBackPatch(
  patch: Record<string, unknown>,
  mappings: GristWidgetColumnMap,
  columns: GristColumnsToMap = []
): { fields: Record<string, unknown>; skipped: string[] } {
  const { id: _id, ...values } = patch
  // With no column declared, a patch names the table's own columns, and one may be called "cells".
  const read = columns.length && typeof values.cells === "object" ? (values.cells as Record<string, GristCell | GristCell[]> | null) : null
  const fields: Record<string, unknown> = {}
  const skipped: string[] = []
  for (const [name, value] of Object.entries(values)) {
    if (value === undefined || (read && name === "cells")) continue
    const real = realOf(mappings, name)
    if (Array.isArray(real) && !(Array.isArray(value) && value.length === real.length)) {
      skipped.push(name)
      continue
    }
    const declared = columns.find((c) => nameOf(c) === name)
    for (const [i, id] of [real].flat().entries()) {
      const given = Array.isArray(real) ? (value as unknown[])[i] : value
      const was = [read?.[name] ?? []].flat()[i]
      const left = was && same(given, gristCellValue(was, declared && typeOf(declared)))
      // The column may be under a second name, which was changed.
      if (left && Object.keys(fields).includes(id)) continue
      fields[id] = left ? was : given
    }
  }
  return { fields, skipped }
}

/** A row's cells by their real column ids, from the widget's own names. */
export const byRealId = <T>(cells: Readonly<Record<string, T | T[]>> | undefined, mappings: GristWidgetColumnMap | null): Record<string, T> =>
  Object.fromEntries(Object.entries(cells ?? {}).flatMap(([name, cell]) => [realOf(mappings, name)].flat().map((id, i) => [id, [cell].flat()[i] as T])))
