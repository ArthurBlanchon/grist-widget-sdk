/**
 * The widget saved in the document: Grist then runs the page the document
 * holds, the build's `saved.json`, instead of opening the widget's address.
 *
 * A widget's place is one row of `_grist_Views_section`. Each change here is
 * one write of that row, its kind (`parentKey`) and its `options` together:
 * a failure leaves it as it was, and one Undo gives it back. Grist ignores the
 * address, kept in the options with the access, the mapping and the settings,
 * while they hold a page: going back only takes the page out.
 */
import { columnKeeper } from "../sdk/runtime/kept-columns"
import { COLUMNS_KEY } from "../sdk/runtime/options-version"
import type { Offer } from "../sdk/runtime/runtime"
import type { GristContextValue } from "../sdk/use-grist"
import { parseDeployPath } from "./deploy-path"
import { folder, SECTIONS, widgetPlaces } from "./places"
import type { ReleasedVersion } from "./released-versions"

// The build's (create-grist-widget/vite): the `saved:` line of the widget's SPEC.md, and its version.
declare const __WIDGET_SAVED__: "" | "on a click" | "by itself" | undefined
declare const __WIDGET_VERSION__: string

/** How the widget may be saved in the document; "" for one that stays at its address, whose build then drops all of this. */
export const SAVED = typeof __WIDGET_SAVED__ === "undefined" ? "" : __WIDGET_SAVED__
/** Written whole, so that the build drops the grant's code from a widget saved on a click. */
export const BY_ITSELF = typeof __WIDGET_SAVED__ !== "undefined" && __WIDGET_SAVED__ === "by itself"
export const VERSION = typeof __WIDGET_VERSION__ === "undefined" ? "" : __WIDGET_VERSION__

/** Why nothing changed: a message of the panel's (chrome/about-saved.tsx). */
export class SavedError extends Error {
  constructor(readonly why: "oldGrist" | "noAnswer" | "damaged" | "notFound") {
    super(why)
  }
}

/** The room the build leaves in the page (create-grist-widget's src/saved.mjs): for its address and the time, and for its site, in its policy. */
const MARK = 'data-saved=""'
const mark = (address: string, at: number) => `data-saved="${address} ${at}"`
const SITE = "https://site.invalid"

function readPage(): { address: string; at: number | null; from?: string } {
  const [address, at] = document.querySelector<HTMLElement>("[data-saved]")?.dataset.saved?.split(" ") ?? []
  return address ? { address, at: Number(at) } : { address: folder(location.href), at: null, from: document.referrer && folder(document.referrer) }
}

/**
 * This page: its address, or the one it was saved from, and when. `from`: the
 * page that led to it, at an address of before that the site sends on to this
 * one (ADR 0038). Read before the widget draws anything: a
 * document's text can hold HTML.
 */
export const PAGE: ReturnType<typeof readPage> = SAVED && typeof document !== "undefined" ? readPage() : { address: "", at: null }

async function read<T>(url: string, signal?: AbortSignal): Promise<T> {
  const answer = await fetch(url, { cache: "no-store", signal }).catch(() => null)
  if (!answer?.ok) throw new SavedError("noAnswer")
  return answer.json().catch(() => {
    throw new SavedError("damaged")
  }) as Promise<T>
}

type SavedPage = { version: string; sha256: string; html: string }

/** The page to save, from the address `at`, whole. */
async function pageAt(at: string, signal?: AbortSignal): Promise<SavedPage> {
  const page = await read<SavedPage>(`${at}saved.json`, signal)
  // Not on a Grist served over plain http, where the browser has no digest.
  if (crypto.subtle) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(page.html))
    if (Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("") !== page.sha256) throw new SavedError("damaged")
  }
  return page
}

const major = (version: string) => version.split(".")[0]
const newerFirst = (a: string, b: string) => b.localeCompare(a, "en", { numeric: true })

/** The number that says whether a release has something for this widget: the last that changed it, or the release's own when the site doesn't say, or says it wrong. */
const lastChange = ({ version, changed }: ReleasedVersion) => (/^\d+\.\d+\.\d+$/.test(changed!) && newerFirst(changed!, version) >= 0 ? changed! : version)

/**
 * The final versions newer than this one: the newest of its major, then the
 * newest of all when that is another major. From the site's `versions.json`; a copy
 * hosted without one has what its own address serves, a whole page that only
 * someone who `asks` waits for. Who doesn't ask is told of a release only if it
 * changed the widget.
 */
export async function newerVersions(asks: boolean, address = PAGE.address, version = VERSION): Promise<Offer[]> {
  const base = new URL(parseDeployPath(new URL(address).pathname).basePath, address).href
  const [numbers, unfinished] = version.split("-")
  const isNewer = (v: string) => !v.includes("-") && newerFirst(v, numbers!) < (unfinished ? 1 : 0)
  const served = await read<ReleasedVersion[]>(`${base}versions.json`).then(
    (list) => list.filter((v) => asks || isNewer(lastChange(v))).map((v) => ({ version: v.version, at: `${base}${v.path ?? `v${v.version}/`}` })),
    async () => (asks ? [{ version: (await pageAt(address)).version, at: address }] : [])
  )
  const newer = served.filter((v) => isNewer(v.version)).sort((a, b) => newerFirst(a.version, b.version))
  const same = newer.find((v) => major(v.version) === major(version))
  const next = newer.find((v) => major(v.version) !== major(version))
  return [...(same ? [{ ...same, major: false }] : []), ...(next ? [{ ...next, major: true }] : [])]
}

/**
 * Writes `html` in the widget's places in the document, or takes it out of
 * them: every place at this page's address or, once saved, the ones saved with
 * it. Grist doesn't say which of them this page is. `address`: theirs from now
 * on. `alone`: only when there is one.
 */
async function rewrite({ runtime, api }: GristContextValue, html?: string, address = PAGE.address, alone = false): Promise<void> {
  const reads = runtime.options.requiredAccess !== "full"
  // Others can read what is kept: nothing for a widget that never asks for its columns, and what was kept before goes.
  const kept = !reads ? null : runtime.asksColumns ? await columnKeeper() : (options: object | null | undefined) => (options && COLUMNS_KEY in options ? { ...options, [COLUMNS_KEY]: undefined } : options)
  const actions = (await widgetPlaces()).flatMap((place) => {
    const { id, options, view } = place
    if (place.kind !== (PAGE.at ? "creator" : "custom")) return []
    if (PAGE.at ? !options.html!.includes(mark(PAGE.address, PAGE.at)) : ![PAGE.address, PAGE.from].includes(place.address)) return []
    const change = {
      // A widget that only reads was given full access for this write alone.
      ...(reads && view.access === "full" ? { access: runtime.options.requiredAccess ?? "read table" } : {}),
      ...(kept ? { widgetOptions: kept(view.widgetOptions, view.columnsMapping) } : {}),
      // As Grist does when someone types an address in the place of a gallery's widget.
      ...(address === PAGE.address ? {} : { url: address, widgetId: null, pluginId: "", widgetDef: null }),
    }
    if (Object.keys(change).length) options.customView = JSON.stringify({ ...view, ...change })
    return [["UpdateRecord", SECTIONS, id, { parentKey: html ? "creator" : "custom", options: JSON.stringify({ ...options, html }) }]]
  })
  if (!actions.length || (alone && actions.length > 1)) throw new SavedError("notFound")
  await api.applyActions(actions, { alert: false })
}

/**
 * Saves the version offered, or the one at the widget's address, in the
 * document. An exact version's address becomes the new one's; any other stays.
 */
export async function save(connection: GristContextValue, offer?: Offer, alone?: boolean): Promise<void> {
  if (!PAGE.at) await canHold()
  const at = offer?.at ?? PAGE.address
  // By itself, the save gives up before someone has started typing: it reloads the widget.
  const page = await pageAt(at, alone ? AbortSignal.timeout(5000) : undefined)
  const address = parseDeployPath(new URL(PAGE.address).pathname).channel.kind === "version" ? at : PAGE.address
  await rewrite(connection, marked(page.html, address), address, alone)
}

/**
 * Before 1.7.22, Grist shows nothing in the place of a page it holds. Its own
 * tables have the columns of the Grist that runs, and `locked` came with
 * 1.7.22; the document's `schemaVersion` is that of the newest it went through.
 */
async function canHold(): Promise<void> {
  if (!("locked" in (await grist.docApi.fetchTable("_grist_Tables")))) throw new SavedError("oldGrist")
}

const marked = (html: string, address: string) => html.replace(SITE, new URL(address).origin).replace(MARK, () => mark(address, Date.now()))

/** What the document would hold of this version, marked at the write that keeps the columns chosen first (first-screen.tsx). */
export async function pageToSave(): Promise<() => string> {
  await canHold()
  const { html } = await pageAt(PAGE.address)
  return () => marked(html, PAGE.address)
}

/** Back to the widget's address. */
export const leave = (connection: GristContextValue) => rewrite(connection)

const CLOSED = "grist-widget:closed-without-access"

/** The page closes without full access. */
export function noteClosing(): void {
  try {
    sessionStorage.setItem(CLOSED, `${Date.now()} ${PAGE.address}`)
  } catch {
    // No storage for a frame in this browser: the widget waits for a click.
  }
}

/**
 * Whether full access was given just now, in front of this person: Grist then
 * opens this page in the very place of one without it, a few milliseconds
 * later. Another document opened in the same tab takes Grist hundreds of them,
 * and a tab in the background is another person's. True once. Never on opening
 * the document again, nor from an Undo of the save, whose page has no storage to
 * write in. `within`: how many milliseconds later at most.
 */
export function justGranted(within = 50): boolean {
  try {
    const [at, address] = sessionStorage.getItem(CLOSED)?.split(" ") ?? []
    sessionStorage.removeItem(CLOSED)
    // On the clock of the note: `performance.timeOrigin` may not count the time the computer slept.
    const opened = Date.now() - performance.now()
    return document.visibilityState === "visible" && address === PAGE.address && Math.abs(opened - Number(at)) < within
  } catch {
    return false
  }
}
