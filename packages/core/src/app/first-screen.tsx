import { Suspense, useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react"

import { createGristApi } from "../sdk/runtime/api"
import { useChromeMessages } from "../sdk/chrome-messages"
import { GristBoundaryScreen } from "../sdk/components/grist-boundary"
import { canBeMapped, pureType } from "../sdk/helpers/grist-mappings"
import { nameOf } from "../sdk/runtime/cells"
import { deriveColumnMappingStatus, deriveStatus } from "../sdk/runtime/derive"
import { columnKeeper } from "../sdk/runtime/kept-columns"
import { gristColumnsToMap } from "../sdk/runtime/ready"
import { createRowReader } from "../sdk/runtime/rows"
import { stableJson, type GristRuntimeState } from "../sdk/runtime/runtime"
import type { GristColumnsToMap, GristWidgetColumnMap } from "../sdk/types"
import { GristContextProvider, useGristRuntime, useGristState, type GristContextValue } from "../sdk/use-grist"
import { WidgetCrashBoundary } from "./chrome/report-problem"
import { folder, SECTIONS, widgetPlaces } from "./places"
import { justGranted, noteClosing, PAGE, pageToSave, SAVED } from "./saved"

/** What a widget's first screen gets, beside `useGrist()`. */
export type FirstScreenProps = {
  /** The widget itself with these columns, on the table's own rows. Nothing in it can be clicked, and it writes nothing. */
  preview: (mappings: GristWidgetColumnMap) => ReactNode
  /**
   * Whether the widget has full access: `listColumns()` then gives the columns' titles and types.
   * True for one that only reads when its write didn't happen: only a person can lower it again, in Grist's panel.
   */
  full: boolean
  /**
   * Keeps these columns in one write, and Grist shows the widget. It also
   * saves the widget in the document, when its `SPEC.md` has a `saved:` line and
   * it is there once. One that only reads asks for full access first, for that
   * write alone: `asking`. False when several copies of the widget wait for
   * their columns on this table, and it can't tell which one it is: they are
   * then for Grist's panel. Rejects, with no alert, when Grist refuses the
   * write, or for a column of a type the declaration doesn't take.
   */
  choose: (mappings: GristWidgetColumnMap) => Promise<boolean>
  /** Grist's panel asks the person for full access. A refusal looks the same: Grist doesn't tell. */
  asking: boolean
  /** Takes that request away. */
  stopAsking: () => void
  /** The columns being written, once full access was given for them. */
  writing: GristWidgetColumnMap | null
}

/** What a widget exports as `FirstScreen`: `defineFirstScreen()` makes it. */
export type GristFirstScreen = ComponentType<{ App: ComponentType; children: ReactNode }> & {
  /** @internal The declared columns, as Grist is told of them when the page opens. */
  told: (columns: GristColumnsToMap | undefined) => GristColumnsToMap | undefined
}

/**
 * The screen a widget shows in its place until it has a first column, and
 * where it proposes them: `App.tsx` exports it as `FirstScreen`.
 * What it takes comes with this function, so a widget without one is no larger.
 */
export function defineFirstScreen(Screen: ComponentType<FirstScreenProps>): GristFirstScreen {
  const InWidget = ({ App, children }: InWidgetProps) => <FirstScreenOr Screen={Screen} App={App}>{children}</FirstScreenOr>
  return Object.assign(InWidget, {
    told: (columns: GristColumnsToMap | undefined) => (canHide() ? optional(columns) : columns),
  })
}

/** Whether Grist would hide this page for a required column that isn't mapped: at its address only, never one the document holds. */
const canHide = () => location.protocol !== "about:"
const optional = (columns: GristColumnsToMap = []): GristColumnsToMap => columns.map((c) => ({ ...(typeof c === "string" ? { name: c } : c), optional: true }))

type InWidgetProps = { App: ComponentType; children: ReactNode }

function FirstScreenOr({ Screen, App, children }: InWidgetProps & { Screen: ComponentType<FirstScreenProps> }) {
  const connection = useGristRuntime()!
  const state = useGristState(connection)
  const { columns } = connection.runtime.options
  const { ok, pending } = deriveColumnMappingStatus(columns, state.mappings)
  const known = state.connection === "ready" && !pending
  // Grist is told that the required columns are, from when they all are there: its panel then reads as for any widget.
  // Never before: it would hide this page and open it again, which would tell it they are optional, and so on for ever.
  const told = useRef(false)
  useEffect(() => {
    if (!known) told.current = false
    else if (canHide() && told.current !== ok) {
      told.current = ok
      void grist.sectionApi?.configure({ columns: gristColumnsToMap(ok ? columns : optional(columns)) })
    }
  }, [known, ok, columns])
  const missing = known && !ok && deriveStatus(state) === "ready"
  // Grist has never had a column for this widget. One deleted since, of another type now, or hidden from this person is named, with nothing.
  const first = missing && !Object.keys(state.mappings!).length
  // Grist's "Open configuration" would open the settings once the widget shows.
  const { closeConfiguration } = connection.api
  useEffect(() => {
    if (missing && state.configurationOpen) closeConfiguration()
  }, [missing, state.configurationOpen, closeConfiguration])
  if (first) return <WidgetCrashBoundary><Host key={state.grantedAccess} Screen={Screen} App={App} connection={connection} state={state} /></WidgetCrashBoundary>
  return missing ? <MapYourColumns /> : <>{children}</>
}

/** The boundary's page, and what Grist says itself of a hidden column when it knows which are required. */
function MapYourColumns() {
  const { t, locale } = useChromeMessages()
  const hidden = {
    en: "If the widget works for other people, the document's access rules hide a column from you: ask its owner, rather than choose another one.",
    fr: "Si le widget fonctionne pour d'autres personnes, les règles d'accès du document vous cachent une colonne : demandez à son propriétaire, plutôt que d'en choisir une autre.",
  }
  return <GristBoundaryScreen title={t.mappingTitle} message={`${t.mappingMessage} ${hidden[locale]}`} lang={locale} />
}

type HostProps = { Screen: ComponentType<FirstScreenProps>; App: ComponentType; connection: GristContextValue; state: GristRuntimeState }

function Host({ Screen, App, connection, state }: HostProps) {
  const { options } = connection.runtime
  const full = state.grantedAccess === "full"
  const [asked, setAsked] = useState<Agreed | null>(null)
  // Opened again with the access it asked for: the columns the person agreed to, whatever would be proposed now.
  const [writing, setWriting] = useState(() => (full && options.requiredAccess !== "full" ? takeKept() : null))
  // The page to save is asked for while the person looks: one write then holds both.
  const [page] = useState(() => (SAVED && !PAGE.at && full ? pageToSave().catch(() => undefined) : undefined))
  const preview = useCallback(
    (mappings: GristWidgetColumnMap) => {
      const key = stableJson(mappings)
      return <Preview key={key} App={App} connection={connection} mappings={mappings} />
    },
    [App, connection]
  )
  useEffect(() => {
    if (!asked) return
    keep(asked)
    window.addEventListener("pagehide", noteClosing)
    ask(connection, "full")
    return () => {
      keep(null)
      window.removeEventListener("pagehide", noteClosing)
      // The one level that takes a request away: Grist keeps it when asked for the level the widget has.
      ask(connection, "none")
    }
  }, [connection, asked])
  useEffect(() => {
    if (!writing) return
    const lists = () => setWriting(null)
    write(connection, writing.mappings, page, writing.where).then((written) => written || lists(), lists)
  }, [connection, writing, page])

  return (
    <Screen
      preview={preview}
      full={full}
      choose={async (mappings) => {
        if (full) return write(connection, mappings, page)
        setAsked({ mappings, where: await whereIs(state) })
        return true
      }}
      asking={asked !== null && !full}
      stopAsking={() => setAsked(null)}
      writing={writing?.mappings ?? null}
    />
  )
}

/** Grist is told of the columns again: it forgets the ones it isn't. */
function ask({ runtime: { options } }: GristContextValue, requiredAccess: "full" | "none") {
  void grist.sectionApi?.configure({ requiredAccess, columns: gristColumnsToMap(canHide() ? optional(options.columns) : options.columns) })
}

function Preview({ App, connection, mappings }: { App: ComponentType; connection: GristContextValue; mappings: GristWidgetColumnMap }) {
  const [seen] = useState(() => previewOf(connection, mappings))
  return (
    // A string: React 18 knows no `inert`, and writes the attribute; React 19 takes it for true.
    <div {...({ inert: "inert" } as object)} style={{ height: "100%", overflow: "hidden" }}>
      <GristContextProvider value={seen}>
        <WidgetCrashBoundary>
          <Suspense fallback={null}>
            <App />
          </Suspense>
        </WidgetCrashBoundary>
      </GristContextProvider>
    </div>
  )
}

/** The widget's connection as it would be with these columns, for a viewer: whatever the widget does by itself, nothing leaves it. */
function previewOf({ runtime }: GristContextValue, picked: GristWidgetColumnMap): GristContextValue {
  // As Grist says them: null for a declared column that nobody mapped, or an empty list where it may be several.
  const mappings = { ...Object.fromEntries((runtime.options.columns ?? []).map((column) => [nameOf(column), typeof column === "object" && column.allowMultiple ? [] : null])), ...picked }
  // No row is selected: a widget shows what can be done with the one that is.
  const viewed = (now: GristRuntimeState): GristRuntimeState => ({ ...now, mappings, record: null, readOnly: true })
  let from = runtime.getState()
  let seen = viewed(from)
  const viewer: GristContextValue["runtime"] = {
    ...runtime,
    rows: createRowReader(runtime.options.columns, runtime.options.schema, runtime.askShown),
    getState() {
      const now = runtime.getState()
      if (now !== from) seen = viewed((from = now))
      return seen
    },
    reload: async () => {},
    update: () => {},
  }
  // Read-only, it refuses the writes to the document. The rest of what a widget can change is refused here.
  const api = createGristApi(viewer)
  const refuse = () => api.applyActions([]) as Promise<never>
  const nothing = async () => {}
  return {
    runtime: viewer,
    api: {
      ...api,
      setWidgetOptions: refuse,
      patchWidgetOptions: refuse,
      setCursorPosition: nothing,
      setLinkedRowSelection: nothing,
      fetchWithAuth: (path, init) => api.fetchWithAuth(path, { ...init, readOnly: true }),
    },
  }
}

/** The document and the table a widget is on. */
const whereIs = async ({ currentTableId }: GristRuntimeState) => `${await grist.docApi.getDocName()} ${currentTableId}`

/** The columns a person agreed to before full access was given, and where. */
type Agreed = { mappings: GristWidgetColumnMap; where: string }

/**
 * Writes the columns in the widget's place in the document, and the page to
 * save with them. Each column by its row in Grist, which a renamed one keeps.
 * `where` they were agreed to, when it was before full access was given.
 */
async function write({ runtime, api }: GristContextValue, mappings: GristWidgetColumnMap, page: Promise<(() => string) | undefined> | undefined, where?: string): Promise<boolean> {
  // Before the rest is read: a change made while the page comes would be written over.
  const html = await Promise.race([page, new Promise<undefined>((late) => setTimeout(late, 5000))])
  const { options, getState } = runtime
  // One that only reads was given full access for this write alone.
  const keeper = options.requiredAccess !== "full" ? columnKeeper() : undefined
  const [tables, columns, places] = await Promise.all([grist.docApi.fetchTable("_grist_Tables"), grist.docApi.fetchTable("_grist_Tables_column"), widgetPlaces()])
  const table = tables.id![tables.tableId!.indexOf(getState().currentTableId)]
  const columnsMapping = Object.fromEntries(
    (gristColumnsToMap(options.columns) ?? []).map((declared) => {
      const name = typeof declared === "string" ? declared : declared.name
      const row = (colId: string) => {
        const at = columns.id!.findIndex((_, i) => columns.parentId![i] === table && columns.colId![i] === colId)
        // Grist would take it for no column, and this screen could no longer choose one.
        if (at < 0 || !canBeMapped(declared, pureType(String(columns.type![at])))) throw new Error(`The column ${colId} can't be ${name}: it was removed, or isn't of a type the widget takes.`)
        return columns.id![at]
      }
      const chosen = mappings[name]
      return [name, Array.isArray(chosen) ? chosen.map(row) : chosen ? row(chosen) : undefined]
    })
  )
  const addresses = [PAGE.address || folder(location.href), PAGE.from ?? (document.referrer && folder(document.referrer))]
  const copies = places.filter(({ kind, address }) => kind === (PAGE.at ? "creator" : "custom") && addresses.includes(address))
  // Grist doesn't say which one this page is: the only one on its table, with its access, that never had a column. Columns hidden from this person are still there.
  const waiting = copies.filter((place) => place.table === table && !place.view.columnsMapping)
  const here = waiting.filter(({ view }) => view.access === "full")
  if (here.length !== 1) return false
  // The person may have gone elsewhere in this tab without answering Grist: to another document or table, or to another page, and the copy that asked still waits on its own.
  if (where && (waiting.some((place) => place.page !== here[0]!.page) || where !== (await whereIs(getState())))) return false
  const { id, options: kept, view } = here[0]!
  // As the save at the grant: never a widget there twice.
  const saved = html && copies.length === 1 ? { html: html() } : undefined
  const reads = keeper && { widgetOptions: (await keeper)(view.widgetOptions, columnsMapping) }
  const customView = JSON.stringify({ ...view, access: options.requiredAccess ?? "read table", columnsMapping, ...reads })
  await api.applyActions([["UpdateRecord", SECTIONS, id, { ...(saved && { parentKey: "creator" }), options: JSON.stringify({ ...kept, ...saved, customView }) }]], { alert: false })
  return true
}

/** By address: another widget of the site has other columns. */
const chosen = () => `grist-widget:columns-chosen ${location.pathname}`

/** The columns a person chose, for the page that full access opens again. */
function keep(agreed: Agreed | null) {
  try {
    if (agreed) sessionStorage.setItem(chosen(), JSON.stringify(agreed))
    else sessionStorage.removeItem(chosen())
  } catch {
    // No storage for a frame in this browser: the lists show again, and their button writes.
  }
}

/** Them, once, when that access was given just now. */
function takeKept(): Agreed | null {
  try {
    const kept = sessionStorage.getItem(chosen())
    keep(null)
    // A slow computer opens the page late, and the person has already agreed to these columns.
    return kept && justGranted(1000) ? (JSON.parse(kept) as Agreed) : null
  } catch {
    return null
  }
}
