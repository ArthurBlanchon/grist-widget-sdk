import { Suspense, useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from "react"

import { createGristApi } from "../sdk/runtime/api"
import { deriveColumnMappingStatus, deriveStatus } from "../sdk/runtime/derive"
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
  /** The columns Grist already has for it. */
  mapped: GristWidgetColumnMap
  /** Whether the widget has full access: `listColumns()` then gives the columns' titles and types. */
  full: boolean
  /**
   * Keeps these columns in one write, and Grist shows the widget. One that
   * only reads asks for full access first, for that write alone: `asking`.
   * False when it can't, because the document has several places this widget
   * could be: the columns are then for Grist's panel.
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
 * The screen a widget shows in its place until its required columns are
 * chosen, and where it proposes them: `App.tsx` exports it as `FirstScreen`.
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
  // Grist is told that the required columns are, from when they are chosen: its panel then reads as for any widget.
  const told = useRef(false)
  useEffect(() => {
    if (!known) told.current = false
    else if (canHide() && told.current !== ok) {
      told.current = ok
      void grist.sectionApi?.configure({ columns: gristColumnsToMap(ok ? columns : optional(columns)) })
    }
  }, [known, ok, columns])
  const first = known && !ok && deriveStatus(state) === "ready"
  return (
    <>
      {first ? <WidgetCrashBoundary><Host key={state.grantedAccess} Screen={Screen} App={App} connection={connection} state={state} /></WidgetCrashBoundary> : null}
      {first ? null : children}
    </>
  )
}

type HostProps = { Screen: ComponentType<FirstScreenProps>; App: ComponentType; connection: GristContextValue; state: GristRuntimeState }

function Host({ Screen, App, connection, state }: HostProps) {
  const { options } = connection.runtime
  const full = state.grantedAccess === "full"
  const [asked, setAsked] = useState<GristWidgetColumnMap | null>(null)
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
    write(connection, writing, page).then((written) => written || lists(), lists)
  }, [connection, writing, page])

  return (
    <Screen
      preview={preview}
      mapped={state.mappings ?? {}}
      full={full}
      choose={async (mappings) => {
        if (full) return write(connection, mappings, page)
        setAsked(mappings)
        return true
      }}
      asking={asked !== null && !full}
      stopAsking={() => setAsked(null)}
      writing={writing}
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
function previewOf({ runtime }: GristContextValue, mappings: GristWidgetColumnMap): GristContextValue {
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

/**
 * Writes the columns in the widget's place in the document, and the page to
 * save with them. Each column by its row in Grist, which a renamed one keeps.
 */
async function write({ runtime, api }: GristContextValue, mappings: GristWidgetColumnMap, page: Promise<string | undefined> | undefined): Promise<boolean> {
  // Before the rest is read: a change made while the page comes would be written over.
  const html = await Promise.race([page, new Promise<undefined>((late) => setTimeout(late, 5000))])
  const { currentTableId, mappings: mapped } = runtime.getState()
  const [tables, columns, places] = await Promise.all([grist.docApi.fetchTable("_grist_Tables"), grist.docApi.fetchTable("_grist_Tables_column"), widgetPlaces()])
  const table = tables.id![tables.tableId!.indexOf(currentTableId)]
  const own = columns.id!.flatMap((ref, i) => (columns.parentId![i] === table ? [[ref, columns.colId![i]] as const] : []))
  const [ids, refs] = [new Map<unknown, unknown>(own), new Map<unknown, unknown>(own.map(([ref, id]) => [id, ref]))]
  const each = (of: ReadonlyMap<unknown, unknown>, column: unknown) => (Array.isArray(column) ? column.map((c) => of.get(c)).filter(Boolean) : (of.get(column) ?? null))
  const same = (a: unknown, b: unknown) => stableJson([a ?? []].flat()) === stableJson([b ?? []].flat())
  // Grist doesn't say which place this page is: the only one with its table, its access and its columns so far.
  const here = places.filter(
    (place) =>
      place.table === table &&
      place.kind === (PAGE.at ? "creator" : "custom") &&
      [PAGE.address || folder(location.href), PAGE.from].includes(place.address) &&
      place.view.access === "full" &&
      Object.keys(mappings).every((name) => same(each(ids, place.view.columnsMapping?.[name]), mapped?.[name]))
  )
  if (here.length !== 1) return false
  const { id, options, view } = here[0]!
  const customView = JSON.stringify({
    ...view,
    // One that only reads was given full access for this write alone.
    access: runtime.options.requiredAccess ?? "read table",
    columnsMapping: { ...view.columnsMapping, ...Object.fromEntries(Object.entries(mappings).map(([name, column]) => [name, each(refs, column)])) },
  })
  await api.applyActions([["UpdateRecord", SECTIONS, id, { ...(html ? { parentKey: "creator" } : {}), options: JSON.stringify({ ...options, ...(html ? { html } : {}), customView }) }]], { alert: false })
  return true
}

/** By address: another widget of the site has other columns. */
const chosen = () => `grist-widget:columns-chosen ${location.pathname}`

/** The columns a person chose, for the page that full access opens again. */
function keep(mappings: GristWidgetColumnMap | null) {
  try {
    if (mappings) sessionStorage.setItem(chosen(), JSON.stringify(mappings))
    else sessionStorage.removeItem(chosen())
  } catch {
    // No storage for a frame in this browser: the lists show again, and their button writes.
  }
}

/** Them, once, when that access was given just now. */
function takeKept(): GristWidgetColumnMap | null {
  try {
    const kept = sessionStorage.getItem(chosen())
    keep(null)
    // A slow computer opens the page late, and the person has already agreed to these columns.
    return kept && justGranted(1000) ? (JSON.parse(kept) as GristWidgetColumnMap) : null
  } catch {
    return null
  }
}
