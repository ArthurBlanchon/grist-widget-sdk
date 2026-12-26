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
import type { GristContextValue } from "../sdk/use-grist"
import { parseDeployPath } from "./deploy-path"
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

/** The folder a page's address is in: `https://site/widget/v0/`, with or without its last slash, `index.html` or parameters. */
function folder(url: string): string {
  const at = new URL(url)
  at.search = at.hash = ""
  at.pathname = at.pathname.replace(/(\/index\.html|\/)?$/, "/")
  return at.href
}

function readPage(): { address: string; at: number | null; from?: string } {
  const [address, at] = document.querySelector<HTMLElement>("[data-saved]")?.dataset.saved?.split(" ") ?? []
  return address ? { address, at: Number(at) } : { address: folder(location.href), at: null, from: document.referrer && folder(document.referrer) }
}

/**
 * This page: its address, or the one it was saved from, and when. `from`: the
 * page that led to it, an older version's when the site sends that one on to
 * its major's address (ADR 0025). Read before the widget draws anything: a
 * document's text can hold HTML.
 */
export const PAGE: ReturnType<typeof readPage> = SAVED ? readPage() : { address: "", at: null }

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

export type Offer = { version: string; at: string; major: boolean }

/**
 * The final versions newer than this one: the newest of its major, then the
 * newest of all when that is another major. From the site's `versions.json`; a copy
 * hosted without one has what its own address serves.
 */
export async function newerVersions(address = PAGE.address, version = VERSION): Promise<Offer[]> {
  const base = new URL(parseDeployPath(new URL(address).pathname).basePath, address).href
  const served = await read<ReleasedVersion[]>(`${base}versions.json`).then(
    (list) => list.map((v) => ({ version: v.version, at: `${base}${v.path ?? `v${v.version}/`}` })),
    async () => [{ version: (await pageAt(address)).version, at: address }]
  )
  const [numbers, unfinished] = version.split("-")
  const newer = served.filter((v) => !v.version.includes("-") && newerFirst(v.version, numbers!) < (unfinished ? 1 : 0)).sort((a, b) => newerFirst(a.version, b.version))
  const same = newer.find((v) => major(v.version) === major(version))
  const next = newer.find((v) => major(v.version) !== major(version))
  return [...(same ? [{ ...same, major: false }] : []), ...(next ? [{ ...next, major: true }] : [])]
}

const SECTIONS = "_grist_Views_section"
type Options = { customView?: string; html?: string }
type CustomView = { url?: string | null; widgetDef?: { url?: string } | null; access?: string }

/**
 * Writes `html` in the widget's places in the document, or takes it out of
 * them: every place at this page's address or, once saved, the ones saved with
 * it. Grist doesn't say which of them this page is. `address`: theirs from now
 * on. `alone`: only when there is one.
 */
async function rewrite({ runtime, api }: GristContextValue, html?: string, address = PAGE.address, alone = false): Promise<void> {
  const reads = runtime.options.requiredAccess !== "full"
  const table = await grist.docApi.fetchTable(SECTIONS)
  const actions = table.id!.flatMap((id, i) => {
    try {
      const options = JSON.parse(String(table.options![i])) as Options
      const view = JSON.parse(options.customView!) as CustomView
      if (table.parentKey![i] !== (PAGE.at ? "creator" : "custom")) return []
      if (PAGE.at ? !options.html!.includes(mark(PAGE.address, PAGE.at)) : ![PAGE.address, PAGE.from].includes(folder(view.url || view.widgetDef!.url!))) return []
      const change = {
        // A widget that only reads was given full access for this write alone.
        ...(reads && view.access === "full" ? { access: runtime.options.requiredAccess ?? "read table" } : {}),
        // As Grist does when someone types an address in the place of a gallery's widget.
        ...(address === PAGE.address ? {} : { url: address, widgetId: null, pluginId: "", widgetDef: null }),
      }
      if (Object.keys(change).length) options.customView = JSON.stringify({ ...view, ...change })
      return [["UpdateRecord", SECTIONS, id, { parentKey: html ? "creator" : "custom", options: JSON.stringify({ ...options, html }) }]]
    } catch {
      return [] // Not a custom widget's options.
    }
  })
  if (!actions.length || (alone && actions.length > 1)) throw new SavedError("notFound")
  await api.applyActions(actions, { alert: false })
}

/**
 * Saves the version offered, or the one at the widget's address, in the
 * document. The address follows it, unless it is what that address now serves:
 * `/v0/` to the new major's, `/v1/`, and an exact version's to the new one's.
 */
export async function save(connection: GristContextValue, offer?: Offer, alone?: boolean): Promise<void> {
  // Before 1.7.22, Grist shows nothing in the place of a page it holds.
  if (!PAGE.at && Number((await grist.docApi.fetchTable("_grist_DocInfo")).schemaVersion![0]) < 47) throw new SavedError("oldGrist")
  const at = offer?.at ?? PAGE.address
  // By itself, the save gives up before someone has started typing: it reloads the widget.
  const page = await pageAt(at, alone ? AbortSignal.timeout(5000) : undefined)
  const exact = parseDeployPath(new URL(PAGE.address).pathname).channel.kind === "version"
  const address = exact || at === PAGE.address ? at : PAGE.address.replace(/\/v\d+\/$/, `/v${major(page.version)}/`)
  await rewrite(connection, page.html.replace(SITE, new URL(address).origin).replace(MARK, () => mark(address, Date.now())), address, alone)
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
 * write in.
 */
export function justGranted(): boolean {
  try {
    const [at, address] = sessionStorage.getItem(CLOSED)?.split(" ") ?? []
    sessionStorage.removeItem(CLOSED)
    // On the clock of the note: `performance.timeOrigin` may not count the time the computer slept.
    const opened = Date.now() - performance.now()
    return document.visibilityState === "visible" && address === PAGE.address && Math.abs(opened - Number(at)) < 50
  } catch {
    return false
  }
}
