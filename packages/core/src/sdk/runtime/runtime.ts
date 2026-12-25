/**
 * The widget's connection to Grist: one store, one `connect()`.
 *
 * The template loads `grist-plugin-api.js` with a classic blocking script, so
 * `window.grist` is there when the widget starts, or it never will be: the
 * check is synchronous (with one more look at `load`, for a page that loads
 * the script asynchronously). Then `grist.ready()` once, and every Grist
 * stream (records, options, mappings, theme) feeds one immutable state that
 * React reads through `useSyncExternalStore`. No polling, no heartbeat: the
 * iframe lives and dies with the Grist page, and a failed call fails where it
 * was made.
 */

import { gristUrlParam } from "../helpers/url-param"
import { parseGristThemeColors, parseGristThemePayload } from "../helpers/grist-theme-payload"
import type { GristSdkAlertKind } from "../helpers/grist-sdk-alerts"
import type { StandardSchema } from "./cells"
import type {
  GristReadyOptions,
  GristRequiredAccess,
  GristRowRecord,
  GristWidgetColumnMap,
  GristWidgetInteraction,
} from "../types"
import { parseAccess } from "./derive"
import {
  declaresReferences,
  messageStream,
  mixesReferenceKinds,
  newRecordStream,
  optionsStream,
  recordsStream,
  recordStream,
  setSectionRead,
  type RecordPayload,
  type RecordsPayload,
} from "./host"
import { checkOptionsVersioning, readWidgetOptions, type OptionsVersioning } from "./options-version"
import { ensureGristReady, resetGristReady } from "./ready"
import { CELLS, checkColumnNames, createRowReader, inOrder, oneRow, SHOWN, type RowsRead, type SentRows } from "./rows"

export type GristConnection = "connecting" | "ready" | "not-embedded" | "unavailable" | "error"
export type GristTheme = "light" | "dark"
/** A write's status: none running, one running, or the last one failed (`actionError` says why). */
export type GristWidgetActionStatus = "idle" | "running" | "error"

export type GristRuntimeState = {
  connection: GristConnection
  /** Why the connection failed (`connection === "error"`). */
  connectionError: string | null
  declaredAccess: GristRequiredAccess
  /** The access Grist reports with the widget options; null before it does. */
  grantedAccess: GristRequiredAccess | null
  record: GristRowRecord | null
  records: GristRowRecord[] | null
  /** @internal What Grist sent a widget that reads cells (rows.ts). `record` has its id only, and `records` nothing. */
  sentRecord: SentRows | null
  sentRecords: SentRows | null
  isNewRecord: boolean
  /** Logical → real column ids; null until Grist reports them. */
  mappings: GristWidgetColumnMap | null
  widgetOptions: Record<string, unknown> | null
  /** Why the widget may not write over its options (optionsVersion), or null. */
  optionsIssue: string | null
  interaction: GristWidgetInteraction | null
  currentTableId: string | null
  theme: GristTheme | null
  /** Grist's colours, font and radius by name, with its theme (app/grist-theme.ts). */
  themeColors: Record<string, string>
  actionStatus: GristWidgetActionStatus
  actionError: string | null
  /** The last read that Grist refused for lack of access, for the alerts. */
  readError: string | null
  /** Logical columns the last `mapBack` couldn't write (allowMultiple), for the alerts. */
  mapBackSkipped: readonly string[]
  /** Grist opened the document read-only (`readonly=true` in the widget's URL, or a write it refused): no write goes through. */
  readOnly: boolean
  /** A write was refused because the document is read-only, for the alerts. */
  readOnlyRefused: boolean
  /** The widget's configuration view is open: Grist's "Open configuration", or `openConfiguration()`. */
  configurationOpen: boolean
  /**
   * The widget wrote its options, and Grist holds them as a draft of the
   * section: they came back as written, and no Revert has replaced them yet.
   * Grist tells a widget nothing on Save, so closing the configuration ends it.
   */
  optionsDraft: boolean
  /** @internal The options the widget last wrote, as stable JSON, until Grist sends others. */
  optionsWritten: string | null
}

/** What a widget asks Grist for (`UseGristOptions`). */
export type GristRuntimeOptions = GristReadyOptions & OptionsVersioning & {
  /** Alert kinds mountGristWidget() never shows for this widget, e.g. ["section-not-linked"]. */
  suppressAlerts?: GristSdkAlertKind[]
  /**
   * The page link the widget can't work without, for its alerts. `"target"`:
   * it follows the row selected in another section (Grist's "Select by"),
   * so a section linked to none gets `section-not-linked`. `"source"`: it is
   * there to drive other sections (with `allowSelectBy`), so one that no
   * section follows gets `source-not-wired`. Unset: the widget works
   * unlinked, and no linking alert shows.
   */
  requiredLinking?: "target" | "source"
  /**
   * Extra rules for the mapped records, as a Standard Schema (zod 4,
   * valibot, arktype…), checked after each cell's declared type. A record
   * that fails keeps its typed values; its issues go to `cellIssues`.
   */
  schema?: StandardSchema
  /**
   * @internal For this repository's widgets only, while they move to cells
   * (ADR 0036): rows as `{ id, cells }`, and `mappedRecord.cells`. It will be
   * how every widget reads, and this option goes then: don't use it.
   */
  cells?: boolean
}

export type GristRuntime = {
  readonly options: GristRuntimeOptions
  /** The rows as cells, for a widget that reads them (`cells: true`). */
  readonly rows?: (state: GristRuntimeState) => RowsRead
  getState(): GristRuntimeState
  subscribe(listener: () => void): () => void
  /** Connects (idempotent). Returns a function that stops listening. */
  start(): () => void
  /** Re-runs `grist.ready()` and re-reads mappings and the table. */
  reload(): Promise<void>
  update(patch: Partial<GristRuntimeState>): void
}

const READY_TIMEOUT_MS = 30_000

/** Whether the widget's URL says the document is read-only, as Grist writes it (`readonly=true`). */
export function isReadOnlyUrl(): boolean {
  return gristUrlParam("readonly") === "true"
}

export function initialRuntimeState(options: GristReadyOptions = {}): GristRuntimeState {
  return {
    connection: "connecting",
    connectionError: null,
    declaredAccess: options.requiredAccess ?? "read table",
    grantedAccess: null,
    record: null,
    records: null,
    sentRecord: null,
    sentRecords: null,
    isNewRecord: false,
    mappings: null,
    widgetOptions: null,
    optionsIssue: null,
    interaction: null,
    currentTableId: null,
    theme: null,
    themeColors: {},
    actionStatus: "idle",
    actionError: null,
    readError: null,
    mapBackSkipped: [],
    readOnly: isReadOnlyUrl(),
    readOnlyRefused: false,
    configurationOpen: false,
    optionsDraft: false,
    optionsWritten: null,
  }
}

function isEmbedded(): boolean {
  try {
    return typeof window !== "undefined" && window.self !== window.top
  } catch {
    return true // a cross-origin parent throws: we are in an iframe
  }
}

const hasGrist = () => typeof grist !== "undefined" && grist !== null

export function createGristRuntime(options: GristRuntimeOptions = {}): GristRuntime {
  checkOptionsVersioning(options)
  checkColumnNames(options)
  let state = initialRuntimeState(options)
  const listeners = new Set<() => void>()
  let starts = 0
  let stopStreams: (() => void) | null = null
  let attempt = 0

  const update = (patch: Partial<GristRuntimeState>) => {
    let changed = false
    for (const key of Object.keys(patch) as (keyof GristRuntimeState)[]) {
      if (!Object.is(state[key], patch[key])) changed = true
    }
    if (!changed) return
    state = { ...state, ...patch }
    for (const l of [...listeners]) l()
  }

  const payload: GristReadyOptions = {
    requiredAccess: options.requiredAccess ?? "read table",
    columns: options.columns ?? [],
    ...(options.allowSelectBy !== undefined ? { allowSelectBy: options.allowSelectBy } : {}),
    ...(options.hasCustomOptions !== undefined ? { hasCustomOptions: options.hasCustomOptions } : {}),
    // Grist's "Open configuration" opens the widget's configuration view
    // (configurationOpen), then calls the widget's own onEditOptions, if any.
    ...(options.hasCustomOptions || options.onEditOptions
      ? {
          onEditOptions: async () => {
            update({ configurationOpen: true, optionsDraft: false, optionsWritten: null })
            await options.onEditOptions?.()
          },
        }
      : {}),
  }

  const refreshTable = async () => {
    try {
      const tableId = await grist.selectedTable?.getTableId()
      if (tableId) update({ currentTableId: tableId })
    } catch {
      // Not every host answers; currentTableId stays as it was.
    }
  }

  const refreshMappings = async () => {
    if (typeof grist.sectionApi?.mappings !== "function") return
    try {
      const mappings = await grist.sectionApi.mappings()
      // A stream may have reported newer mappings while this was in flight.
      if (state.mappings === null) update({ mappings: (mappings as GristWidgetColumnMap | null) ?? {} })
    } catch {
      // The streams report mappings too.
    }
  }

  const connect = async () => {
    const mine = ++attempt
    update({ connection: "connecting", connectionError: null })
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      await Promise.race([
        ensureGristReady(payload),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error(`Grist did not answer grist.ready() within ${READY_TIMEOUT_MS / 1000} s.`)), READY_TIMEOUT_MS)
        }),
      ])
    } catch (err) {
      if (mine === attempt) update({ connection: "error", connectionError: err instanceof Error ? err.message : String(err) })
      return
    } finally {
      clearTimeout(timer)
    }
    if (mine !== attempt) return
    update({ connection: "ready" })
    await Promise.all([refreshMappings(), refreshTable()])
  }

  /**
   * What references show, for a widget that reads cells: a second read of the
   * section, from the browser's memory, beside each one Grist sends. Only once
   * a component has looked at a reference's `shown`.
   */
  let showing = false
  const view = () => (grist.docApi?.fetchSelectedTable ? grist.docApi : grist) as Required<Pick<typeof grist, "fetchSelectedTable" | "fetchSelectedRecord">>
  /** The turn of the last rows sent, and of the last given: a second read may end after a newer one, which wins. */
  const reads = { record: 0, records: 0 }
  const given = { record: 0, records: 0 }
  const receive = (what: keyof typeof reads, cells: SentRows["cells"], shown: () => Promise<SentRows["cells"]>, emit: (rows: SentRows) => void) => {
    const turn = ++reads[what]
    const give = (rows: SentRows) => {
      if (turn < given[what]) return
      given[what] = turn
      emit(rows)
    }
    if (!showing) return give({ cells })
    void shown().then(
      (columns) => give({ cells, shown: inOrder(columns, cells.id!) }),
      () => give({ cells })
    )
  }
  const receiveRecord = ({ record, mappings }: RecordPayload, patch: Partial<GristRuntimeState> = { isNewRecord: false }) => {
    const mapped = mappings ? { mappings } : {}
    if (!record || !options.cells) {
      given.record = ++reads.record
      // Copies: a host may reuse one record object and mutate it in place.
      return update({ record: record ? ({ ...record } as GristRowRecord) : null, sentRecord: null, ...patch, ...mapped })
    }
    const id = record.id as number
    receive(
      "record",
      oneRow(record),
      async () => oneRow({ ...(await view().fetchSelectedRecord(id, SHOWN)), id }),
      (sentRecord) => update({ record: { id }, sentRecord, ...patch, ...mapped })
    )
  }
  const receiveRecords = ({ records, mappings }: RecordsPayload) => {
    const mapped = mappings ? { mappings } : {}
    if (Array.isArray(records)) return update({ records: records.map((r) => ({ ...r }) as GristRowRecord), ...mapped })
    receive(
      "records",
      records,
      () => view().fetchSelectedTable(SHOWN),
      (sentRecords) => update({ sentRecords, ...mapped })
    )
  }
  const ask = () => {
    if (showing) return
    showing = true
    const [record, records] = [recordStream.peek(), recordsStream.peek()]
    if (record?.record) receiveRecord(record, {})
    if (records) receiveRecords(records)
  }

  const read = options.cells ? createRowReader(options.columns, options.schema, ask) : undefined

  const listen = () => {
    const offs = [
      recordStream.subscribe((payload) => receiveRecord(payload)),
      recordsStream.subscribe((payload) => {
        receiveRecords(payload)
        void refreshTable()
      }),
      // Options written under an older version reach the widget migrated, in
      // memory (options-version.ts): nothing is written on load.
      optionsStream.subscribe(({ options: saved, interaction }) => {
        const read = readWidgetOptions(saved, options)
        // The widget's own write comes back as a draft of the section; other
        // options (Grist's Revert, the saved ones) end it.
        const written = state.optionsWritten
        const draft = written !== null && stableJson(saved) === written
        update({
          optionsDraft: draft,
          ...(written !== null && !draft ? { optionsWritten: null } : {}),
          widgetOptions: read.options,
          optionsIssue: read.issue,
          interaction,
          grantedAccess: parseAccess(interaction?.access_level) ?? state.grantedAccess,
        })
      }),
      newRecordStream.subscribe(({ mappings }) => {
        reads.record++
        update({ isNewRecord: true, ...(mappings ? { mappings } : {}) })
      }),
      messageStream.subscribe((msg) => {
        const theme = parseGristThemePayload(msg)
        if (theme) update({ theme, themeColors: parseGristThemeColors(msg) })
      }),
    ]
    return () => offs.forEach((off) => off())
  }

  const begin = () => {
    if (!isEmbedded()) return update({ connection: "not-embedded" })
    if (!hasGrist()) {
      // A page that loads the plugin API asynchronously: one more look once
      // everything has loaded, then it is unavailable.
      if (typeof document !== "undefined" && document.readyState !== "complete" && typeof window !== "undefined") {
        window.addEventListener("load", () => (hasGrist() ? begin() : update({ connection: "unavailable" })), { once: true })
        return
      }
      return update({ connection: "unavailable" })
    }
    // Bound before ready(): Grist may push the first record during it. A
    // declared reference column asks for row ids (host.ts).
    setSectionRead(options.cells ? CELLS : declaresReferences(options.columns) ? { keepEncoded: false, expandRefs: false } : undefined)
    if (options.requiredLinking !== undefined && options.requiredLinking !== "target" && options.requiredLinking !== "source") {
      console.warn(`grist-widget-sdk: requiredLinking is "target", "source" or unset, not ${JSON.stringify(options.requiredLinking)}: no linking alert will show.`)
    }
    if (options.requiredLinking === "source" && !options.allowSelectBy) {
      console.warn(
        'grist-widget-sdk: requiredLinking: "source" needs allowSelectBy: true, or Grist offers no section this widget to follow.'
      )
    }
    if (!options.cells && mixesReferenceKinds(options.columns)) {
      console.warn(
        "grist-widget-sdk: this widget declares a Ref column and a Text,Ref one. Grist then sends row ids for every reference, so the Text,Ref column reads the id, not the name."
      )
    }
    stopStreams ??= listen()
    void connect()
  }

  return {
    options,
    rows: read && (({ sentRecord, sentRecords, mappings }) => read({ record: sentRecord, records: sentRecords, mappings })),
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    start() {
      // Grist builds the widget's URL with readonly=true on a read-only document.
      if (starts === 0) update({ readOnly: isReadOnlyUrl() })
      if (starts++ === 0) begin()
      return () => {
        if (--starts > 0) return
        stopStreams?.()
        stopStreams = null
      }
    },
    async reload() {
      if (!hasGrist() || !isEmbedded()) return begin()
      resetGristReady()
      update({ mappings: null })
      stopStreams ??= listen()
      await connect()
    },
    update,
  }
}

/** JSON with sorted keys: options compare by content, whatever order a host keeps them in. */
export function stableJson(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : v
  )
}
