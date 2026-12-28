/**
 * `useGrist()`'s methods, created once per runtime: every one is
 * referentially stable for the widget's lifetime, and reads `grist` when
 * called (the emulator installs and removes it in tests).
 */

import { sectionView } from "./host"
import { loadColumnMetadataByTable, type ReplicaTableColumnMetaLite } from "../helpers/build-replica-document"
import { isGristNoiseColumn, type GristNoiseColumnsOptions } from "../helpers/grist-columns-filters"
import { isCell } from "../helpers/grist-cell"
import { fetchAttachmentBlob, getAttachmentDownloadUrl, type GristFetchedAttachmentBlob } from "../helpers/grist-attachment-download"
import { uploadGristAttachment, type GristAttachmentUploadResult } from "../helpers/grist-attachment-upload"
import { clearGristAccessTokenCache, fetchWithGristAuth } from "../helpers/grist-fetch-with-auth"
import type { GristUserActionTuple } from "../helpers/grist-user-actions"
import type {
  GristApplyUserActionsOptions,
  GristCursorPos,
  GristDocApi,
  GristFetchSelectedOptions,
  GristSeenRow,
  GristTableNewRecord,
  GristTableOperations,
  GristTableOpOptions,
  GristTableUpdateRecord,
  GristUpdateOptions,
} from "../types"
import { byRealId } from "./derive"
import { keptColumns } from "./kept-columns"
import { readWidgetOptions, writeWidgetOptions } from "./options-version"
import { CELLS, inOrder, oneRow, sectionRows, SHOWN, tableRows, type GristColumnarTable, type GristRow } from "./rows"
import { stableJson, type GristRuntime } from "./runtime"
import { asGiven, changesOf, GristWriteError, seenAsGiven, storeRecords, storeUpdates, type GristWrites } from "./write-door"

export type ListTablesOptions = {
  /** Include Grist's own tables (`_grist_*`, `GristHidden_*`). */
  includeSystem?: boolean
}

/** `listColumns()`'s options: which columns to leave out. By default the row id, `manualSort` and Grist's helper columns. */
export type ListColumnsOptions = GristNoiseColumnsOptions & {
  /** Include every column, Grist's helper and bookkeeping ones too. */
  includeSystem?: boolean
}

/** One column of a table, as `listColumns()` gives it. */
export type GristColumnInfo = {
  colId: string
  /** Grist's type: `Text`, `Choice`, `Ref:People`, `RefList:Tags`, `Date`, `DateTime:Europe/Paris`… */
  type?: string
  label?: string
  isFormula?: boolean
  formula?: string
  description?: string
  /** The column's settings in Grist, parsed: `choices` for a Choice or ChoiceList column, `dateFormat`, `currency`… */
  widgetOptions?: Record<string, unknown>
  /** For a Ref or RefList column, the id of the referenced table's column its cells show. */
  visibleCol?: string
  /**
   * That column's type and settings: how `gristCellText` writes what the reference shows. Missing when
   * it shows no column; `{}`, without `visibleCol`, when the access rules hide the one it shows.
   */
  shows?: Pick<GristColumnInfo, "type" | "widgetOptions">
}

/**
 * A table's rows, `{ id, cells }`, its cells under their real column ids.
 * Without a table id, the widget's own table as its section shows it (its
 * filters and sort applied); with one, any table (full access), in Grist's
 * row order.
 */
export type FetchRows = {
  (tableId?: string | null): Promise<GristRow[]>
  /** The section's rows with every column of its table, those it doesn't show too (full access). A widget that maps its columns gets those only. */
  (tableId: null, options: { includeColumns: "normal" }): Promise<GristRow[]>
  /** The table as Grist stores it, a list per column: what `applyActions` copies from one row to another. */
  (tableId: string, options: { columnar: true }): Promise<GristColumnarTable>
}

/** The methods `useGrist()` returns next to its state: reads, writes, attachments and the cursor. */
export type GristApi = {
  reload: () => Promise<void>
  fetchRows: FetchRows
  listTables: (options?: ListTablesOptions) => Promise<string[]>
  listColumns: (tableId: string, options?: ListColumnsOptions) => Promise<GristColumnInfo[]>
  table: GristTableOperations
  getTable: (tableId: string) => GristTableOperations
  /**
   * Several changes in one, in one table or more: all of them are written, or
   * none, and one Undo takes them back. Resolves to the ids of the rows added.
   */
  write: (make: (writes: GristWrites) => void, options?: Pick<GristTableOpOptions, "alert">) => Promise<number[]>
  applyActions: (actions: GristUserActionTuple[], options?: GristApplyUserActionsOptions & Pick<GristTableOpOptions, "alert">) => Promise<unknown>
  setWidgetOptions: (options: Record<string, unknown>) => Promise<void>
  patchWidgetOptions: (patch: Record<string, unknown>) => Promise<void>
  /** Opens the widget's configuration view (`configurationOpen`), as Grist's "Open configuration" does. */
  openConfiguration: () => void
  /** Closes it: the view's close button, Escape, or once its settings are saved. */
  closeConfiguration: () => void
  setCursorPosition: (pos: GristCursorPos) => Promise<void>
  /** Shows only these rows in the linked sections, `null` for every row. Not from a summary table: a view of its source would show the rows with the same ids there; move the cursor instead. */
  setLinkedRowSelection: (rowIds: number[] | null) => Promise<void>
  getAttachmentUrl: (attachmentId: number | string, options?: { readOnly?: boolean }) => Promise<string>
  fetchAttachmentBlob: (attachmentId: number | string, options?: { readOnly?: boolean }) => Promise<GristFetchedAttachmentBlob>
  uploadAttachment: (file: Blob | File, options?: { fileName?: string } & Pick<GristTableOpOptions, "alert">) => Promise<GristAttachmentUploadResult>
  fetchWithAuth: (path: string, init?: RequestInit & { readOnly?: boolean }) => Promise<Response>
}

const ACCESS_ERROR = [/access not granted/i, /need higher access level/i, /requires.*full.*access/i, /RPC_ONCALL_ERROR Access/i]

export function isAccessInsufficientError(message: string): boolean {
  return ACCESS_ERROR.some((re) => re.test(message))
}

const message = (err: unknown) => (err instanceof Error ? err.message : String(err))

/** Why a write is refused on a read-only document: Grist's own message, and what it means. */
export const READ_ONLY_ERROR = "No write access: the document is open read-only."

export function createGristApi(runtime: GristRuntime): GristApi {
  const docApi = (): GristDocApi => {
    if (runtime.getState().connection !== "ready" || typeof grist === "undefined" || !grist.docApi) {
      throw new Error("Grist is not ready: wait for useGrist().status === \"ready\".")
    }
    return grist.docApi
  }

  /** A read: an access refusal is kept for the alerts, cleared by the next read that succeeds. */
  const read = async <T>(fn: () => Promise<T>): Promise<T> => {
    try {
      const out = await fn()
      if (runtime.getState().readError) runtime.update({ readError: null })
      return out
    } catch (err) {
      if (isAccessInsufficientError(message(err))) runtime.update({ readError: message(err) })
      throw err
    }
  }

  /**
   * A write: tracked in `actionStatus` / `actionError`. Overlapping writes
   * count as one run: `actionStatus` stays `"running"` until the last one
   * ends, then is `"error"` if any of them failed. A failure is shown in the
   * alerts and rejects the returned promise, always with a `GristWriteError`,
   * which the SDK already handles: a write nobody awaits (`onClick={() =>
   * w.table.update(...)}`) doesn't log an unhandled rejection. Without
   * `alert`, the caller shows the failure.
   */
  let running = 0
  let failure: { said: string; error: unknown } | null = null
  let patching: Promise<unknown> = Promise.resolve()
  const write = <T>(fn: () => Promise<T>, alert = true): Promise<T> => {
    // A read-only document: refused here, as Grist would ("No write access"),
    // without a round trip; the alerts say why, so actionError stays as it is.
    if (runtime.getState().readOnly) {
      if (!runtime.getState().readOnlyRefused) runtime.update({ readOnlyRefused: true })
      const refused = Promise.reject(new GristWriteError("refused", [], READ_ONLY_ERROR))
      refused.catch(() => {})
      return refused
    }
    if (running++ === 0) failure = null
    runtime.update({ actionStatus: "running", actionError: null, actionFailure: null })
    const done = (async () => {
      try {
        return await fn()
      } catch (err) {
        const said = message(err)
        // A widget saved in the document has no address to say it is read-only: Grist's refusal does.
        if (said.startsWith("No write access")) runtime.update({ readOnly: true, readOnlyRefused: true })
        else if (alert) failure = { said, error: err }
        throw err instanceof GristWriteError ? err : new GristWriteError("refused", [], said, { cause: err })
      } finally {
        if (--running === 0) runtime.update(failure ? { actionStatus: "error", actionError: failure.said, actionFailure: failure.error } : { actionStatus: "idle" })
      }
    })()
    done.catch(() => {})
    return done
  }

  /** The table's columns, asked at each write: one whose type has just changed would store something else. */
  const columnsOf = async (tableId: string, adds: boolean) => {
    const columns = (await allColumns()).get(tableId)
    if (!columns && !adds) throw new GristWriteError("invalid", [], `No table ${tableId}, or the access rules hide it.`)
    return columns ?? new Map<string, ReplicaTableColumnMetaLite>()
  }

  /**
   * The rows as they are, just before they are written. The section's come
   * from the browser's memory, which Grist keeps current; another table is
   * asked of the server, whole, and only for a write that compares.
   */
  const rowsNow = async (ops: GristTableOperations | null, tableId: string, records: GristTableUpdateRecord[], compared: boolean) => {
    const found = new Map<number, Record<string, unknown>>()
    const take = (table: GristColumnarTable) => {
      const at = new Map(table.id!.map((id, i) => [id, i]))
      const names = Object.keys(table)
      for (const { id } of records) {
        const row = at.has(id) ? Object.fromEntries(names.map((name) => [name, table[name]![at.get(id)!]])) : {}
        // Asked for a row it doesn't have, the section gives back the id alone.
        if (Object.entries(row).some(([name, cell]) => name !== "id" && cell !== undefined)) found.set(id, row)
      }
    }
    if (ops === grist.selectedTable || tableId === runtime.getState().currentTableId) {
      const options = { ...CELLS, includeColumns: "normal" as const }
      const only = records.length === 1 && records[0]!.id
      take(only ? oneRow({ ...(await sectionView().fetchSelectedRecord(only, options)), id: only }) : await selectedColumns(options))
    }
    // The section may leave a row out: it is filtered, or shows another table.
    if (compared && !records.every(({ id, fields }) => Object.keys(fields).every((column) => found.get(id)?.[column] !== undefined))) take(await tableColumns(tableId))
    return found
  }

  /** A mapped record too says what the section's cells were, under the widget's own names. */
  const seenIn = (tableId: string, { id, cells }: GristSeenRow): GristSeenRow => {
    const { currentTableId, mappings } = runtime.getState()
    return { id, cells: tableId === currentTableId ? { ...byRealId(cells, mappings), ...cells } : cells }
  }

  const tableOps = (resolve: () => GristTableOperations): GristTableOperations => {
    /** Through the door. `to` gets the options that are Grist's. */
    const send = <T extends object, O extends object, R>(
      records: T | T[],
      { seen, alert, ...options }: O & GristUpdateOptions<GristSeenRow | readonly GristSeenRow[]>,
      to: (ops: GristTableOperations, records: T | T[], options: object) => Promise<R>,
      does: "add" | "update" | "upsert"
    ) =>
      write(async () => {
        const given = asGiven([records].flat() as T[])
        const were = seen && [seen].flat().map(seenAsGiven)
        const ops = resolve()
        const oneOrAll = (list: T[]) => (Array.isArray(records) ? list : list[0]!)
        const tableId = await ops.getTableId()
        const columns = await columnsOf(tableId, does === "add")
        if (does !== "update") return to(ops, oneOrAll(storeRecords(given, columns, does === "add")), options)

        const rows = given as unknown as GristTableUpdateRecord[]
        const now = await rowsNow(ops, tableId, rows, Boolean(seen) || rows.some(({ fields }) => Object.values(fields).some(isCell)))
        const stored = storeUpdates(rows, columns, now, were?.map((row) => seenIn(tableId, row)))
        // Nothing changed: Grist has nothing to do.
        if (!stored.some(({ fields }) => Object.keys(fields).length)) return undefined as R
        return to(ops, oneOrAll(stored as unknown as T[]), options)
      }, alert)
    return {
      getTableId: () => resolve().getTableId(),
      create: ((records: GristTableNewRecord | GristTableNewRecord[], opts = {}) => send(records, opts, (ops, stored, options) => ops.create(stored as GristTableNewRecord, options), "add")) as GristTableOperations["create"],
      update: (records, opts = {}) => send(records, opts, (ops, stored, options) => ops.update(stored, options), "update"),
      upsert: (records, opts = {}) => send(records, opts, (ops, stored, options) => ops.upsert(stored, options), "upsert"),
      destroy: (ids, { alert } = {}) => write(() => resolve().destroy(asGiven(ids)), alert),
    }
  }
  const tables = new Map<string, GristTableOperations>()

  const selectedColumns = (options: GristFetchSelectedOptions): Promise<GristColumnarTable> =>
    read(async () => {
      const impl = docApi().fetchSelectedTable ?? grist.fetchSelectedTable
      if (!impl) throw new Error("fetchSelectedTable is not available in this Grist version")
      return (await impl(options)) as GristColumnarTable
    })
  const tableColumns = (tableId: string): Promise<GristColumnarTable> =>
    read(async () => (await docApi().fetchTable(tableId)) as GristColumnarTable)

  /** Every column's type and settings, asked once for the reads made together: a type can change between two others. */
  let asked: ReturnType<typeof loadColumnMetadataByTable> | null = null
  const allColumns = () =>
    (asked ??= loadColumnMetadataByTable(docApi(), true).finally(() => {
      asked = null
    }))

  const fetchRows = (async (tableId?: string | null, { columnar, includeColumns }: { columnar?: true; includeColumns?: "normal" } = {}) => {
    if (tableId == null) {
      const [cells, shown] = await Promise.all([CELLS, SHOWN].map((as) => selectedColumns({ ...as, includeColumns }))) as [GristColumnarTable, GristColumnarTable]
      return sectionRows({ cells, shown: inOrder(shown, cells.id!) }, runtime.options.columns, runtime.getState().mappings)
    }
    if (columnar) return tableColumns(tableId)
    const [table, all] = await Promise.all([tableColumns(tableId), allColumns()])
    const columns = all.get(tableId)
    // Without its type, a date would read as a number. Grist lists no column of its own tables.
    if (!columns && !tableId.startsWith("_grist_")) throw new Error(`Grist gave no column for the table ${tableId}.`)
    return tableRows(table, columns ?? new Map())
  }) as FetchRows

  return {
    reload: () => runtime.reload(),

    fetchRows,
    listTables: (options) =>
      read(async () => {
        const all = [...(await docApi().listTables())]
        return options?.includeSystem ? all : all.filter((t) => !t.startsWith("_grist") && !t.startsWith("GristHidden_"))
      }),
    listColumns: (tableId, options) => {
      runtime.asksColumns = true
      return read(async () => {
        const all = await allColumns().catch(() => null)
        const { currentTableId, columnsKept, mappings } = runtime.getState()
        if (!all) return tableId === currentTableId ? keptColumns(columnsKept, tableId, mappings) : []
        const meta = all.get(tableId)
        if (!meta) return []
        // A Ref's visible column is a column of the referenced table: colRefs are document-wide.
        const byRef = new Map<number, [colId: string, column: ReplicaTableColumnMetaLite]>()
        for (const cols of all.values()) for (const column of cols) if (column[1].colRef !== undefined) byRef.set(column[1].colRef, column)
        const noise: GristNoiseColumnsOptions = {
          excludeId: options?.excludeId ?? true,
          excludeGristHelpers: options?.excludeGristHelpers ?? true,
          // `NOW()` or `user.Name` is also the default of a column people fill in: left out, a mapped one would have no type.
          excludeLoggingColumns: options?.excludeLoggingColumns ?? false,
          excludeManualSort: options?.excludeManualSort ?? true,
        }
        return [...meta]
          // Grist gives them by number, or in any order to someone the access rules hide something from. Its own views go by position.
          .sort(([, a], [, b]) => (a.parentPos ?? Infinity) - (b.parentPos ?? Infinity))
          .filter(([colId, m]) => options?.includeSystem || !isGristNoiseColumn(colId, m, noise))
          .map(([colId, m]) => {
            const info: GristColumnInfo = { colId, type: m.type, label: m.label, isFormula: m.isFormula, formula: m.formula, description: m.description }
            if (m.widgetOptions) info.widgetOptions = m.widgetOptions
            const visible = m.visibleColRef ? byRef.get(m.visibleColRef) : undefined
            if (visible) {
              const [colId, { type, widgetOptions }] = visible
              Object.assign(info, { visibleCol: colId, shows: widgetOptions ? { type, widgetOptions } : { type } } satisfies Partial<GristColumnInfo>)
            } else if (m.visibleColRef) {
              // The access rules hide the column it shows: it isn't one that shows nothing.
              info.shows = {}
            }
            return info
          })
      })
    },

    table: tableOps(() => {
      if (!grist.selectedTable) throw new Error("grist.selectedTable is not available in this Grist version")
      return grist.selectedTable
    }),
    getTable: (tableId) => {
      let ops = tables.get(tableId)
      if (!ops) {
        tables.set(
          tableId,
          (ops = tableOps(() => {
            if (typeof grist.getTable !== "function") throw new Error("grist.getTable is not available in this Grist version")
            return grist.getTable(tableId)
          }))
        )
      }
      return ops
    },
    write: (make, { alert } = {}) =>
      write(async () => {
        const changes = changesOf(make)
        const made = new Set(changes.flatMap((change) => (change.does === "add" ? [change.row] : [])))
        const tableIds = [...new Set(changes.map(({ tableId }) => tableId))]
        const columns = new Map(await Promise.all(tableIds.map(async (id) => [id, await columnsOf(id, changes.every(({ tableId, does }) => tableId !== id || does === "add"))] as const)))
        const rows = new Map<string, ReadonlyMap<number, Record<string, unknown>>>()
        const compare = async (id: string) => {
          const updates = changes.flatMap((change) => (change.tableId === id && change.does === "update" ? [change] : []))
          if (updates.length) rows.set(id, await rowsNow(null, id, updates, updates.some(({ seen, fields }) => seen || Object.values(fields).some(isCell))))
        }
        // The section's last: they come from memory, and what changes while another table is read is then in them.
        const { currentTableId } = runtime.getState()
        await Promise.all(tableIds.map((id) => id !== currentTableId && compare(id)))
        if (currentTableId && columns.has(currentTableId)) await compare(currentTableId)

        const actions: GristUserActionTuple[] = []
        const added: number[] = []
        const failures: GristWriteError[] = []
        const set = new Map<string, Set<string>>()
        for (const change of changes) {
          const { tableId } = change
          try {
            if (change.does === "remove") actions.push(["RemoveRecord", tableId, change.id])
            else if (change.does === "add") {
              const [{ fields }] = storeRecords([{ fields: change.fields }], columns.get(tableId)!, true, made) as [GristTableNewRecord]
              added.push(actions.length)
              actions.push(["AddRecord", tableId, change.row.id, fields])
            } else {
              const row = `${tableId} ${change.id}`
              const before = set.get(row) ?? new Set()
              const [{ fields }] = storeUpdates([change], columns.get(tableId)!, rows.get(tableId)!, change.seen && [seenIn(tableId, change.seen)], { made, set: before }) as [GristTableUpdateRecord]
              const names = Object.keys(fields)
              set.set(row, new Set([...before, ...names]))
              if (names.length) actions.push(["UpdateRecord", tableId, change.id, fields])
            }
          } catch (err) {
            if (!(err instanceof GristWriteError)) throw err
            failures.push(err)
          }
        }
        // One reason, and every cell it is the reason for.
        const [first] = failures
        if (first) throw first.cells.length ? new GristWriteError(first.reason, failures.flatMap(({ reason, cells }) => (reason === first.reason ? cells : []))) : first
        if (!actions.length) return []
        const { retValues } = (await docApi().applyUserActions(actions)) as { retValues: unknown[] }
        return added.map((at) => retValues[at] as number)
      }, alert),
    applyActions: (actions, { alert, ...options } = {}) => write(() => docApi().applyUserActions(actions, options), alert),

    // On the same queue as patches: a set between a patch's read and its
    // write would be lost. Copied: the caller may change its object before its turn.
    setWidgetOptions: (options) => {
      const given = structuredClone(options)
      const run = patching.then(async () => {
        const current = (await grist.getOptions()) as Record<string, unknown> | null
        const next = writeWidgetOptions(given, readWidgetOptions(current, runtime.options), runtime.options)
        // Before the write: Grist may send the options back during it.
        runtime.update({ optionsWritten: stableJson(next) })
        await grist.setOptions(next).catch((err: unknown) => {
          runtime.update({ optionsWritten: null })
          throw err
        })
      })
      patching = run.catch(() => undefined)
      return run
    },
    // One patch at a time: each reads the options the previous one wrote, so two patches
    // made together (a chart's kind, then its total) both land instead of the second
    // overwriting the first with options read before it.
    patchWidgetOptions: (patch) => {
      const given = structuredClone(patch)
      const run = patching.then(async () => {
        // The patch merges into the options as the widget reads them:
        // migrated, under the current version.
        const current = (await grist.getOptions()) as Record<string, unknown> | null
        const read = readWidgetOptions(current, runtime.options)
        const next = writeWidgetOptions({ ...read.options, ...given }, read, runtime.options)
        runtime.update({ optionsWritten: stableJson(next) })
        await grist.setOptions(next).catch((err: unknown) => {
          runtime.update({ optionsWritten: null })
          throw err
        })
        // Grist sends them back a moment later: until then, the widget would still read the old ones.
        runtime.update({ widgetOptions: readWidgetOptions(next, runtime.options).options })
      })
      patching = run.catch(() => undefined)
      return run
    },
    // Opening starts afresh: a write from elsewhere, maybe saved since, isn't this view's.
    openConfiguration: () => runtime.update({ configurationOpen: true, optionsDraft: false, optionsWritten: null }),
    // Closing forgets the draft: Grist tells a widget nothing on Save.
    closeConfiguration: () => runtime.update({ configurationOpen: false, optionsDraft: false, optionsWritten: null }),

    setCursorPosition: async (pos) => {
      if (!grist.setCursorPos) throw new Error("setCursorPos is not available in this Grist version")
      await grist.setCursorPos(pos)
    },
    setLinkedRowSelection: async (rowIds) => {
      if (!grist.setSelectedRows) throw new Error("setSelectedRows is not available in this Grist version")
      await grist.setSelectedRows(rowIds)
    },

    getAttachmentUrl: (id, options) => read(() => getAttachmentDownloadUrl(docApi(), id, options)),
    fetchAttachmentBlob: (id, options) => read(() => fetchAttachmentBlob(docApi(), id, options)),
    uploadAttachment: (file, { alert, ...options } = {}) =>
      write(async () => {
        const upload = () => uploadGristAttachment(docApi(), file, options)
        try {
          return await upload()
        } catch (err) {
          // Grist says so to a viewer, but also to a visitor trying a copy, which only a write makes. An empty
          // write tells them apart: refused to the first, it makes the second's copy, where the upload then goes.
          if (!message(err).startsWith('Attachment upload failed (403): {"error":"No write access')) throw err
          await docApi().applyUserActions([])
          clearGristAccessTokenCache()
          return upload()
        }
      }, alert),
    fetchWithAuth: (path, init) => read(() => fetchWithGristAuth(docApi(), path, init)),
  }
}
