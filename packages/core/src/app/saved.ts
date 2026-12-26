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
import type { GristRequiredAccess } from "../sdk"
import { parseDeployPath } from "./deploy-path"
import type { ReleasedVersion } from "./released-versions"

// The build's (create-grist-widget/vite): the `saved:` line of the widget's SPEC.md, and its version.
declare const __WIDGET_SAVED__: "" | "on a click" | "by itself" | undefined
declare const __WIDGET_VERSION__: string

/** How the widget may be saved in the document; "" for one that stays at its address, whose build then drops all of this. */
export const SAVED = typeof __WIDGET_SAVED__ === "undefined" ? "" : __WIDGET_SAVED__
export const VERSION = typeof __WIDGET_VERSION__ === "undefined" ? "" : __WIDGET_VERSION__

/** Why nothing changed: a message of the panel's (chrome/about-saved.tsx). */
export class SavedError extends Error {
  constructor(readonly why: "oldGrist" | "noAnswer" | "damaged" | "notFound") {
    super(why)
  }
}

/** The room the build leaves in the page (create-grist-widget's src/saved.mjs): for its address and the time, and for its site, in its policy. */
const MARK = 'data-saved="'
const SITE = "https://site.invalid"

/** The folder a page's address is in: `https://site/widget/v0/`, with or without its last slash, `index.html` or parameters. */
const folder = (url: string) => url.replace(/[?#].*/, "").replace(/(\/index\.html|\/)?$/, "/")

/** This page: its address, or the one it was saved from, and when. */
export function thisPage(): { address: string; at: number | null } {
  const [address, at] = document.querySelector<HTMLElement>("[data-saved]")?.dataset.saved?.split(" ") ?? []
  return address ? { address, at: Number(at) } : { address: folder(location.href), at: null }
}

async function read<T>(url: string): Promise<T> {
  const answer = await fetch(url, { cache: "no-store" }).catch(() => null)
  if (!answer?.ok) throw new SavedError("noAnswer")
  return answer.json().catch(() => {
    throw new SavedError("damaged")
  }) as Promise<T>
}

type SavedPage = { version: string; sha256: string; html: string }

/** The page to save, from the address `at`, whole. */
async function pageAt(at: string): Promise<SavedPage> {
  const page = await read<SavedPage>(`${at}saved.json`)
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
 * The versions newer than this one: the newest of its major, then the newest
 * of all when that is another major. From the site's `versions.json`; a copy
 * hosted without one has what its own address serves.
 */
export async function newerVersions(address: string, version = VERSION): Promise<Offer[]> {
  const base = new URL(parseDeployPath(new URL(address).pathname).basePath, address).href
  const served = await read<ReleasedVersion[]>(`${base}versions.json`).then(
    (list) => list.map((v) => ({ version: v.version, at: `${base}${v.path ?? `v${v.version}/`}` })),
    async () => [{ version: (await pageAt(address)).version, at: address }]
  )
  const newer = served.filter((v) => newerFirst(v.version, version) < 0).sort((a, b) => newerFirst(a.version, b.version))
  const same = newer.find((v) => major(v.version) === major(version))
  const next = newer.find((v) => major(v.version) !== major(version))
  return [...(same ? [{ ...same, major: false }] : []), ...(next ? [{ ...next, major: true }] : [])]
}

const SECTIONS = "_grist_Views_section"
type Options = { customView?: string; html?: string }
type CustomView = { url?: string | null; widgetDef?: { url?: string } | null; access?: string }

/** Rewrites every place the widget has in the document, wherever this page is one of them: Grist doesn't say which one. */
async function rewrite(change: (options: Options) => { parentKey: string; options: Options }, access: GristRequiredAccess): Promise<void> {
  const { address, at } = thisPage()
  const table = await grist.docApi.fetchTable(SECTIONS)
  const actions = table.id!.flatMap((id, i) => {
    let options: Options
    let view: CustomView
    try {
      options = JSON.parse(String(table.options![i] || "{}")) as Options
      view = JSON.parse(options.customView || "{}") as CustomView
    } catch {
      return []
    }
    const kind = table.parentKey![i]
    const here = at ? kind === "creator" && options.html?.includes(`${MARK}${address} `) : kind === "custom" && folder(view.url || view.widgetDef?.url || "") === address
    if (!here) return []
    // A widget that only reads was given full access for this write alone.
    if (access !== "full") options.customView = JSON.stringify({ ...view, access })
    const row = change(options)
    return [["UpdateRecord", SECTIONS, id, { ...row, options: JSON.stringify(row.options) }]]
  })
  if (!actions.length) throw new SavedError("notFound")
  await grist.docApi.applyUserActions(actions)
}

/** Saves the version served at `from` in the document, in the place of the address or of the version saved there. */
export async function save(access: GristRequiredAccess, from?: string): Promise<void> {
  const { address, at } = thisPage()
  // Before 1.7.22, Grist shows nothing in the place of a page it holds.
  if (!at && Number((await grist.docApi.fetchTable("_grist_DocInfo")).schemaVersion![0]) < 47) throw new SavedError("oldGrist")
  const page = await pageAt(from ?? address)
  const html = page.html.replace(SITE, new URL(address).origin).replace(MARK, () => `${MARK}${address} ${Date.now()}`)
  await rewrite((options) => ({ parentKey: "creator", options: { ...options, html } }), access)
}

/** Back to the widget's address. */
export const leave = (access: GristRequiredAccess) => rewrite((options) => ({ parentKey: "custom", options: { ...options, html: undefined } }), access)
