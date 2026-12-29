/**
 * `useGrist()`: the widget's one object for Grist — its connection, the
 * selected record and the section's records, column mapping, writes, widget
 * options, linking and the document's REST API.
 *
 * It reads the connection of the `<GristWidgetProvider>` above it (what
 * `mountGristWidget()` renders), and throws outside one: `useGristOptional()`
 * returns `null` there instead.
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from "react"

import type { ValidateColumnMappingsResult } from "./helpers/grist-mappings"
import { createGristApi, type GristApi } from "./runtime/api"
import {
  deriveColumnMappingStatus,
  deriveError,
  deriveStatus,
  byRealId,
  mapBackPatch,
  type GristWidgetStatus,
} from "./runtime/derive"
import type { GristCellIssue } from "./runtime/cells"
import { ALL_STREAMS } from "./runtime/host"
import { resetGristReady } from "./runtime/ready"
import { createRowReader, type GristRow, type RowsRead } from "./runtime/rows"
import { GristWriteError } from "./runtime/write-door"
import {
  createGristRuntime,
  initialRuntimeState,
  type GristRuntime,
  type GristRuntimeOptions,
  type GristRuntimeState,
  type GristTheme,
  type GristWidgetActionStatus,
} from "./runtime/runtime"
import type { GristSeenRow, GristTableOpOptions, GristUpdateOptions, GristWidgetColumnMap } from "./types"

export type { GristTheme, GristWidgetActionStatus, GristWidgetStatus }
export type { FetchRows, GristColumnInfo, ListColumnsOptions, ListTablesOptions } from "./runtime/api"

/** What the widget asks Grist for: access, columns to map, and the alerts it doesn't want. */
export type UseGristOptions = GristRuntimeOptions

/** A write under declared names: any of the mapped record's fields, but not the row's own `id` and `cells`. */
export type GristRecordPatch<TMapped> = Partial<Omit<TMapped, "id" | "cells">>

/** Derived from the selection: no row, a row, or the add-row placeholder. */
export type GristWidgetMode = "empty" | "row" | "new-row"

/**
 * The widget's Grist state and API. Every method is referentially stable for
 * the widget's lifetime: safe in effect dependencies. The object itself is
 * new whenever a value changes; depend on the members you use, not on it.
 */
export type UseGristResult<TMapped = Record<string, unknown>> = GristApi & {
  /** `"booting"` until Grist answers, then `"ready"`; `"unavailable"` outside Grist; `"error"` otherwise. */
  status: GristWidgetStatus
  /** Why the widget can't run (status `"error"` or `"unavailable"`), else null. */
  error: string | null
  /** Grist's light or dark theme, null until Grist sends it. */
  theme: GristTheme | null

  /** The selected row, `{ id, cells }`, its cells under their real column ids. Null when Grist's cursor is on none, or on the empty line (`mode`). */
  record: GristRow | null
  /** The section's rows (what its filters show), like `record`. Null until Grist has sent them; no row at first stays null for up to a second, as a real Grist says so while its table loads. */
  records: GristRow[] | null
  /**
   * The selected row under the declared column names, each a plain value of
   * its declared type, or null when its cell holds none: `cells`, beside
   * them, says why (empty, hidden, an error…). Null until every required
   * column is mapped.
   */
  mappedRecord: TMapped | null
  /** Every row of the section, like `mappedRecord`. */
  mappedRecords: TMapped[] | null
  /** The mapped cells for the document's owner to fix, by row: an error, a text its column doesn't take, or one the widget's `schema` refuses. */
  cellIssues: readonly GristCellIssue[]
  /** Declared column name → the Grist column id(s) mapped to it. */
  mappings: GristWidgetColumnMap
  /** Whether every required declared column is mapped (`pending` until Grist reports mappings). */
  columnMappingStatus: ValidateColumnMappingsResult
  mode: GristWidgetMode
  /** The Grist column id mapped to a declared name, or the name itself. */
  resolveMappedColumnId: (name: string) => string
  /**
   * A patch under declared names, by real column ids, for `table.update`: it
   * only renames, and `table` encodes. `applyActions` would store its lists
   * as errors.
   */
  mapBack: (patch: Partial<TMapped>) => Record<string, unknown>
  /**
   * Writes a patch under declared names to the selected row (or to `rowId`):
   * `mapBack` + `table.update` in one call.
   * Rejects when no row is selected. With `{ seen: row }`, the record the
   * person had on screen, it doesn't write over what someone changed since.
   */
  updateRecord: {
    (patch: GristRecordPatch<TMapped>, options?: GristUpdateOptions): Promise<void>
    (rowId: number, patch: GristRecordPatch<TMapped>, options?: GristUpdateOptions): Promise<void>
  }
  /** Adds a row to the section's table from a patch under declared names; resolves to its row id. */
  addRecord: (patch: GristRecordPatch<TMapped>, options?: Pick<GristTableOpOptions, "alert">) => Promise<number>
  /** The section's table id. */
  currentTableId: string | null
  /**
   * `record` is the row someone chose in the section this one follows (Grist's
   * "Select by"). False without one, when no row is selected, or when it only filters
   * this section: `record` is then a row of this section's own, the first at the start. A widget
   * that selects several rows there (`setLinkedRowSelection`) filters this section too, and
   * Grist doesn't tell it apart: it stays true. Null while Grist doesn't say.
   */
  recordChosen: boolean | null

  /**
   * The document is open read-only (a viewer, a snapshot, view mode): writes
   * are refused, and the SDK's alerts say so. Disable what would write. A
   * widget saved in the document learns it from the first write Grist refuses.
   */
  readOnly: boolean
  /**
   * This widget is saved in the document, and a newer version of it is out:
   * mark the button that opens its settings, where it is installed.
   */
  updateAvailable: boolean

  /** The last write's state. */
  actionStatus: GristWidgetActionStatus
  actionError: string | null

  /** The options Grist stores for this widget, migrated (optionsVersion), null until it sends them. */
  widgetOptions: Record<string, unknown> | null
  /**
   * The widget's configuration view is open: Grist's "Open configuration"
   * button (with `hasCustomOptions: true`) or `openConfiguration()` opened
   * it, and `closeConfiguration()` hasn't closed it. The widget draws the
   * view; the SDK keeps the state.
   */
  configurationOpen: boolean
  /**
   * The widget wrote its options and Grist holds them as a draft of the
   * section, as it does for sort and filters: only its Save, at the top of
   * the section, keeps them for everyone. `false` again on Grist's Revert,
   * and when the configuration view closes: Grist tells a widget nothing on
   * Save. The Settings view of `mountGristWidget()` says so while it's true.
   */
  optionsDraft: boolean
  /**
   * Why the widget may not write over its options, or null: written by a
   * newer version of it, or not migrated. `setWidgetOptions({})` resets them.
   */
  optionsIssue: string | null
}

/** @internal */
export type GristContextValue = { runtime: GristRuntime; api: GristApi }

const GristContext = createContext<GristContextValue | null>(null)
GristContext.displayName = "GristContext"

/** @internal The provider's (or the page's) runtime, for the SDK's own components. */
export function useGristRuntime(): GristContextValue | null {
  return useContext(GristContext)
}

function newConnection(options: UseGristOptions | undefined): GristContextValue {
  const runtime = createGristRuntime(options)
  return { runtime, api: createGristApi(runtime) }
}

/** @internal Tests: forget every Grist binding. */
export function resetGristForTests(): void {
  resetGristReady()
  for (const s of ALL_STREAMS) s.reset()
}

export const GristContextProvider = GristContext.Provider
export { newConnection }

const serverState = () => initialRuntimeState()

/** The connection's state, re-rendering on every change. */
export function useGristState(connection: GristContextValue): GristRuntimeState {
  const { runtime } = connection
  useEffect(() => runtime.start(), [runtime])
  return useSyncExternalStore(runtime.subscribe, runtime.getState, serverState)
}

/** A patch by real column ids. The alerts name what is left out. */
function mapBackOn(runtime: GristRuntime, patch: Record<string, unknown>): Record<string, unknown> {
  const { mappings, mapBackSkipped } = runtime.getState()
  const { fields, skipped } = mapBackPatch(patch, mappings ?? EMPTY_MAPPINGS, runtime.options.columns)
  if (mapBackSkipped.join("\0") !== skipped.join("\0")) runtime.update({ mapBackSkipped: skipped })
  return fields
}

type RecordWrites = Pick<UseGristResult, "updateRecord" | "addRecord">

/** `updateRecord` / `addRecord`: stable, reading the mappings and the selection when called. */
function recordWrites(connection: GristContextValue): RecordWrites {
  const { runtime, api } = connection
  /** A write that names its columns as the widget declares them, in its error too. Handled: the alerts show it. */
  const named = <T>(writing: Promise<T>): Promise<T> => {
    const names = new Map(Object.entries(runtime.getState().mappings ?? {}).flatMap(([name, real]) => [real].flat().map((id) => [id, name])))
    const done = writing.catch((err: unknown) => {
      if (!(err instanceof GristWriteError) || !err.cells.length) throw err
      throw new GristWriteError(err.reason, err.cells.map((cell) => ({ ...cell, column: names.get(cell.column) ?? cell.column })))
    })
    done.catch(() => {})
    return done
  }
  /** The row it was, under its real column ids. */
  const seenIn = ({ id, cells }: GristSeenRow): GristSeenRow => ({ id, cells: byRealId(cells, runtime.getState().mappings) })
  const updateRecord = ((a: number | Record<string, unknown>, b?: Record<string, unknown>, c?: GristUpdateOptions) => {
    const rowId = typeof a === "number" ? a : runtime.getState().record?.cells.id![0]
    const [patch, { seen, alert } = {}] = typeof a === "number" ? [b ?? {}, c] : [a, b as GristUpdateOptions | undefined]
    if (typeof rowId !== "number") {
      return Promise.reject(new GristWriteError("invalid", [], "updateRecord(): no row is selected. Pass the row id: updateRecord(rowId, patch)."))
    }
    return named(api.table.update({ id: rowId, fields: mapBackOn(runtime, patch) }, { alert, ...(seen && { seen: seenIn(seen) }) }))
  }) as RecordWrites["updateRecord"]
  const addRecord = (patch: Record<string, unknown>, options?: Pick<GristTableOpOptions, "alert">) =>
    named(api.table.create({ fields: mapBackOn(runtime, patch) }, options).then((created) => (Array.isArray(created) ? created[0]! : created).id))
  return { updateRecord, addRecord }
}

function buildResult<TMapped>(
  state: GristRuntimeState,
  rows: RowsRead,
  connection: GristContextValue,
  mapBack: (patch: Partial<TMapped>) => Record<string, unknown>,
  resolveMappedColumnId: (name: string) => string,
  writes: RecordWrites
): UseGristResult<TMapped> {
  const { runtime, api } = connection
  const status = deriveStatus(state)
  const columns = runtime.options.columns
  const link = state.interaction?.linking
  const result = {
    ...api,
    status,
    error: deriveError(state),
    theme: state.theme,
    record: rows.record,
    records: rows.records,
    mappedRecord: rows.mappedRecord,
    mappedRecords: rows.mappedRecords,
    cellIssues: rows.issues,
    mappings: state.mappings ?? EMPTY_MAPPINGS,
    columnMappingStatus: deriveColumnMappingStatus(columns, state.mappings),
    mode: state.isNewRecord ? "new-row" : state.record ? "row" : "empty",
    resolveMappedColumnId,
    mapBack,
    updateRecord: writes.updateRecord as UseGristResult<TMapped>["updateRecord"],
    addRecord: writes.addRecord as UseGristResult<TMapped>["addRecord"],
    currentTableId: state.currentTableId,
    recordChosen: link ? !!state.record && !!link.asTarget?.startsWith("Cursor:") : null,
    readOnly: state.readOnly,
    updateAvailable: !!state.offers?.length && !state.updatesOff && !state.readOnly,
    actionStatus: state.actionStatus,
    actionError: state.actionError,
    widgetOptions: state.widgetOptions,
    optionsIssue: state.optionsIssue,
    configurationOpen: state.configurationOpen,
    optionsDraft: state.optionsDraft,
  } as UseGristResult<TMapped>
  return result
}

const EMPTY_MAPPINGS: GristWidgetColumnMap = Object.freeze({}) as GristWidgetColumnMap

function useGristResult<TMapped>(connection: GristContextValue): UseGristResult<TMapped> {
  const state = useGristState(connection)
  const mappings = state.mappings ?? EMPTY_MAPPINGS
  const { runtime } = connection
  const resolveMappedColumnId = useCallback(
    (name: string) => {
      const real = mappings[name]
      if (typeof real === "string" && real) return real
      if (Array.isArray(real) && typeof real[0] === "string") return real[0]
      return name
    },
    [mappings]
  )
  const mapBack = useCallback((patch: Partial<TMapped>) => mapBackOn(runtime, patch as Record<string, unknown>), [runtime])
  const rows = runtime.rows(state)
  const writes = useMemo(() => recordWrites(connection), [connection])
  return useMemo(
    () => buildResult<TMapped>(state, rows, connection, mapBack, resolveMappedColumnId, writes),
    [state, rows, connection, mapBack, resolveMappedColumnId, writes]
  )
}

/**
 * The widget's Grist state and API, from the nearest `<GristWidgetProvider>`:
 * `mountGristWidget()` renders one inside Grist, and `renderWithGrist(<App />,
 * { widget })` in a test. Throws outside one; a component that also runs
 * outside Grist calls `useGristOptional()`.
 */
export function useGrist<TMapped = Record<string, unknown>>(): UseGristResult<TMapped> {
  const fromProvider = useContext(GristContext)
  if (!fromProvider) {
    throw new Error(
      "useGrist() must be used inside <GristWidgetProvider>: mountGristWidget() renders one, and in a test " +
        "renderWithGrist(<App />, { widget }) does. A component that also runs outside Grist calls useGristOptional()."
    )
  }
  return useGristResult<TMapped>(fromProvider)
}

/** `useGrist()` inside a provider, or null outside one: for components that also work without Grist. */
export function useGristOptional<TMapped = Record<string, unknown>>(): UseGristResult<TMapped> | null {
  const fromProvider = useContext(GristContext)
  // The hooks below run in both branches; the provider only decides which connection they read.
  const result = useGristResult<TMapped>(fromProvider ?? DETACHED)
  return fromProvider ? result : null
}

/** A connection that never starts: what useGristOptional reads outside a provider. */
const DETACHED: GristContextValue = (() => {
  const state = initialRuntimeState()
  const runtime: GristRuntime = {
    options: {},
    rows: createRowReader([], undefined, () => {}),
    getState: () => state,
    subscribe: () => () => {},
    start: () => () => {},
    reload: async () => {},
    update: () => {},
    askShown: () => {},
  }
  return { runtime, api: createGristApi(runtime) }
})()

/** @internal The nearest provider's connection and its state (idle outside one). */
export function useNearestGristState(): {
  connection: GristContextValue | null
  state: GristRuntimeState
  cellIssues: readonly GristCellIssue[]
} {
  const connection = useContext(GristContext)
  const state = useGristState(connection ?? DETACHED)
  const { issues } = (connection ?? DETACHED).runtime.rows(state)
  return { connection, state, cellIssues: issues }
}
