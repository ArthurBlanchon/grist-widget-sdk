/**
 * A widget saved in the document (src/app/saved.ts): what it writes there, and
 * the versions it offers.
 */
import { afterEach, expect, it, vi } from "vitest"

import { leave, newerVersions, save } from "../../src/app/saved"

const ADDRESS = "http://localhost:3000/widgets/board/v0/"
const PAGE = '<meta content="connect-src https://site.invalid" /><script id="build" data-saved=""></script>'
const sha256 = async (text: string) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))), (b) => b.toString(16).padStart(2, "0")).join("")

/** The site: a path answers its JSON, any other nothing. */
function site(files: Record<string, unknown>) {
  vi.stubGlobal("fetch", async (url: string) => {
    const body = files[url.replace("http://localhost:3000/widgets/board/", "")]
    return { ok: body !== undefined, json: async () => body }
  })
}

const view = (url: string, more = {}) => JSON.stringify({ mode: "url", url, access: "full", columnsMapping: { Title: 3 }, widgetOptions: { order: [1] }, ...more })
/** The document's sections, as `[parentKey, options]`, their row ids from 1; what the widget writes there is returned. */
function documentWith(...sections: [string, object][]) {
  const applyUserActions = vi.fn(async (actions: unknown[][]) => actions)
  const tables: Record<string, Record<string, unknown[]>> = {
    _grist_Views_section: { id: sections.map((_, i) => i + 1), parentKey: sections.map(([kind]) => kind), options: sections.map(([, options]) => JSON.stringify(options)) },
    _grist_DocInfo: { id: [1], schemaVersion: [47] },
  }
  vi.stubGlobal("grist", { docApi: { fetchTable: async (id: string) => tables[id], applyUserActions } })
  return applyUserActions
}

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ""
})

it("saves and goes back in one write each, the widget's places and nothing else", async () => {
  window.history.replaceState(null, "", "/widgets/board/v0/index.html?access=full")
  site({ "v0/saved.json": { version: "0.2.0", sha256: await sha256(PAGE), html: PAGE } })
  const mine = { customView: view(`${ADDRESS}?x=1`), chartType: "bar" }
  const saving = documentWith(["record", {}], ["custom", mine], ["custom", { customView: view("https://other.example/v0/") }], ["custom", mine])
  await save("full")
  expect(saving).toHaveBeenCalledOnce()
  const actions = saving.mock.calls[0]![0] as [string, string, number, { parentKey: string; options: string }][]
  expect(actions.map(([, table, id, row]) => [table, id, row.parentKey])).toEqual([
    ["_grist_Views_section", 2, "creator"],
    ["_grist_Views_section", 4, "creator"],
  ])
  const { html, ...kept } = JSON.parse(actions[0]![3].options) as { html: string }
  expect(kept).toEqual(mine)
  expect(html).toMatch(/connect-src http:\/\/localhost:3000".*data-saved="http:\/\/localhost:3000\/widgets\/board\/v0\/ \d+"/)

  // Now as Grist runs it from the document, with another widget saved there too.
  document.body.innerHTML = html
  const leaving = documentWith(["creator", JSON.parse(actions[0]![3].options) as object], ["creator", { customView: "{}", html: html.replace("board", "gantt") }])
  await leave("full")
  expect(leaving.mock.calls).toEqual([[[["UpdateRecord", "_grist_Views_section", 1, { parentKey: "custom", options: JSON.stringify(mine) }]]]])
})

it("lowers the access a widget that only reads was given to save itself", async () => {
  window.history.replaceState(null, "", "/widgets/board/v0/")
  site({ "v0/saved.json": { version: "0.2.0", sha256: await sha256(PAGE), html: PAGE } })
  const saving = documentWith(["custom", { customView: view(ADDRESS) }])
  await save("read table")
  const [[, , , row]] = saving.mock.calls[0]![0] as [[string, string, number, { options: string }]]
  expect((JSON.parse(row.options) as { customView: string }).customView).toBe(view(ADDRESS, { access: "read table" }))
})

it("writes nothing from a damaged file, nor in a Grist that couldn't show it", async () => {
  window.history.replaceState(null, "", "/widgets/board/v0/")
  site({ "v0/saved.json": { version: "0.2.0", sha256: await sha256(PAGE), html: `${PAGE} ` } })
  const saving = documentWith(["custom", { customView: view(ADDRESS) }])
  await expect(save("full")).rejects.toMatchObject({ why: "damaged" })
  vi.stubGlobal("grist", { docApi: { ...grist.docApi, fetchTable: async () => ({ schemaVersion: [45] }) } })
  await expect(save("full")).rejects.toMatchObject({ why: "oldGrist" })
  expect(saving).not.toHaveBeenCalled()
})

it("offers the newest version of its major, and another major as such", async () => {
  const at = (path: string) => `http://localhost:3000/widgets/board/${path}`
  site({ "versions.json": ["1.0.0", "0.10.0", "0.9.0", "0.2.0"].map((version) => ({ version, path: `${version}/` })) })
  expect(await newerVersions(ADDRESS, "0.9.0")).toEqual([
    { version: "0.10.0", at: at("0.10.0/"), major: false },
    { version: "1.0.0", at: at("1.0.0/"), major: true },
  ])
  expect(await newerVersions(ADDRESS, "1.0.0")).toEqual([])
  // A folder hosted alone: what it serves now.
  site({ "v0/saved.json": { version: "0.3.0", sha256: await sha256(PAGE), html: PAGE } })
  expect(await newerVersions(ADDRESS, "0.2.0")).toEqual([{ version: "0.3.0", at: ADDRESS, major: false }])
})
