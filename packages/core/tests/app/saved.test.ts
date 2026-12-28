/**
 * A widget saved in the document (src/app/saved.ts): what it writes there, and
 * the versions it offers.
 */
import { act, render, screen } from "@testing-library/react"
import { createElement } from "react"
import { afterEach, expect, it, vi } from "vitest"

import { createGristApi } from "../../src/sdk/runtime/api"
import type { GristContextValue } from "../../src/sdk/use-grist"

const BASE = "http://localhost:3000/widgets/board/"
const ADDRESS = `${BASE}v0/`
const FILE = '<meta content="connect-src https://site.invalid" /><script data-saved=""></script>'
const sha256 = async (text: string) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))), (b) => b.toString(16).padStart(2, "0")).join("")
const file = async (version: string) => ({ version, sha256: await sha256(FILE), html: FILE })

/** The widget's module as a page loads it: at an address, or from the document (`html`). */
async function opened(at: { html: string } | string) {
  document.body.innerHTML = typeof at === "string" ? "" : at.html
  if (typeof at === "string") window.history.replaceState(null, "", at)
  vi.stubGlobal("__WIDGET_SAVED__", "on a click")
  vi.stubGlobal("__WIDGET_VERSION__", "0.2.0")
  vi.resetModules()
  return import("../../src/app/saved")
}

/** The site: a path under the widget's answers its JSON, any other nothing. */
function site(files: Record<string, unknown>) {
  vi.stubGlobal("fetch", async (url: string) => {
    const body = files[url.replace(BASE, "")]
    return { ok: body !== undefined, json: async () => body }
  })
}

const view = (url: string, more = {}) => JSON.stringify({ mode: "url", url, access: "full", columnsMapping: { Title: 3 }, widgetOptions: { order: [1] }, ...more })

type Written = [string, string, number, { parentKey: string; options: string }][]

type Rule = [tableId: string, colIds: string, permissionsText: string]

/** The document's sections, as `[parentKey, options]`, their row ids from 1, and a widget there that needs `requiredAccess`. `access`: its access rules, null for someone they are hidden from, and whether its forms are published. `written()`: the one write it made. */
function documentWith(sections: [string, object][], requiredAccess: "full" | "read table" = "full", grist: "1.7.22" | "1.7.10" = "1.7.22", access: { rules?: Rule[] | null; forms?: boolean[] } = {}) {
  const { rules = [], forms = [] } = access
  // Every document has a resource, and an empty rule until its rules are turned off in Grist.
  const all = rules && ([["", "", ""], ...rules] as Rule[])
  const tables: Record<string, Record<string, unknown[]>> = {
    _grist_Views_section: { id: sections.map((_, i) => i + 1), parentKey: sections.map(([kind]) => kind), options: sections.map(([, options]) => JSON.stringify(options)) },
    // The document's own number, and the columns of the Grist that runs: a document may have been through a newer one.
    _grist_DocInfo: { id: [1], schemaVersion: [48], documentSettings: ['{"locale":"fr-FR","currency":"EUR"}'] },
    _grist_Tables_column: {
      id: [3, 4, 5],
      parentId: [2, 2, 2],
      colId: ["Spent", "Rate", "Service"],
      label: ["Dépensé", "Rate", "Service"],
      type: ["Numeric", "Any", "Text"],
      formula: ["", "$formula", ""],
      widgetOptions: ['{"numMode":"currency","decimals":0,"alignment":"right"}', '{"numMode":"currency","currency":"USD"}', ""],
    },
    _grist_ACLResources: all ? { id: all.map((_, i) => i + 1), tableId: all.map(([table]) => table), colIds: all.map(([, ids]) => ids) } : { id: [] },
    _grist_ACLRules: rules?.length ? { id: all!.map((_, i) => i + 1), resource: all!.map((_, i) => i + 1), permissionsText: all!.map(([, , says]) => says) } : { id: [] },
    _grist_Shares: { id: forms.map((_, i) => i + 1), options: forms.map((publish) => JSON.stringify({ publish })) },
    _grist_Tables: { id: [1, 2], tableId: ["Other", "Table1"], ...(grist === "1.7.22" ? { locked: [false, false] } : {}) },
  }
  vi.stubGlobal("grist", { docApi: { fetchTable: async (id: string) => tables[id] } })
  const applyActions = vi.fn(async (_actions: unknown[][]) => {})
  const written = () => {
    expect(applyActions).toHaveBeenCalledOnce()
    return applyActions.mock.calls[0]![0] as Written
  }
  return { connection: { runtime: { options: { requiredAccess }, asksColumns: true }, api: { applyActions } } as unknown as GristContextValue, applyActions, written }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it("saves and goes back in one write each, the widget's places and nothing else", async () => {
  site({ "v0/saved.json": await file("0.2.0") })
  const mine = { customView: view(`${ADDRESS}?x=1`), chartType: "bar" }
  const saving = documentWith([["record", {}], ["custom", mine], ["custom", { customView: view("https://other.example/v0/") }], ["custom", mine]])
  await (await opened("/widgets/board/v0/index.html?access=full")).save(saving.connection)
  expect(saving.written().map(([, table, id, row]) => [table, id, row.parentKey])).toEqual([
    ["_grist_Views_section", 2, "creator"],
    ["_grist_Views_section", 4, "creator"],
  ])
  const saved = JSON.parse(saving.written()[0]![3].options) as { html: string }
  const { html, ...kept } = saved
  expect(kept).toEqual(mine)
  expect(html).toMatch(/connect-src http:\/\/localhost:3000".*data-saved="http:\/\/localhost:3000\/widgets\/board\/v0\/ \d+"/)

  // Now as Grist runs it from the document, where another copy was saved at another time.
  const leaving = documentWith([["creator", saved], ["creator", { ...mine, html: html.replace(/ \d+"/, ' 1"') }]])
  await (await opened({ html })).leave(leaving.connection)
  expect(leaving.written()).toEqual([["UpdateRecord", "_grist_Views_section", 1, { parentKey: "custom", options: JSON.stringify(mine) }]])
})

it("leaves a copy set to an older version alone, unless the site sends that one on to this page", async () => {
  site({ "v0/saved.json": await file("0.2.0") })
  const places: [string, object][] = [["custom", { customView: view(ADDRESS) }], ["custom", { customView: view(`${BASE}0.1.0/`) }]]
  const apart = documentWith(places)
  await (await opened("/widgets/board/v0/")).save(apart.connection)
  expect(apart.written().map(([, , id]) => id)).toEqual([1])
  vi.spyOn(document, "referrer", "get").mockReturnValue(`${BASE}0.1.0/?access=full`)
  const sentOn = documentWith(places)
  await (await opened("/widgets/board/v0/")).save(sentOn.connection)
  expect(sentOn.written().map(([, , id]) => id)).toEqual([1, 2])
})

it("lowers the access a widget that only reads was given to save itself, raises none, and keeps what it won't be told of its columns", async () => {
  site({ "v0/saved.json": await file("0.2.0") })
  const saving = documentWith([["custom", { customView: view(ADDRESS) }], ["custom", { customView: view(ADDRESS, { access: "none", columnsMapping: { Title: null, Tags: [4, 5, 9] }, widgetOptions: null }) }]], "read table")
  await (await opened("/widgets/board/v0/")).save(saving.connection)
  expect(saving.written().map(([, , , row]) => JSON.parse((JSON.parse(row.options) as { customView: string }).customView))).toMatchObject([
    // The document's currency, and nothing else of the column: not its choices, nor its formula.
    { access: "read table", widgetOptions: { order: [1], __columns: { "Table1.Spent": { label: "Dépensé", type: "Numeric", widgetOptions: { numMode: "currency", currency: "EUR", decimals: 0 } } } } },
    // Text has no format to keep, and 9 is hidden from this person.
    { access: "none", widgetOptions: { __columns: { "Table1.Rate": { label: "Rate", type: "Any", widgetOptions: { numMode: "currency", currency: "USD" } } } } },
  ])
  expect(saving.written().map(([, , , row]) => row.options).join()).not.toMatch(/formula|alignment|Service/)
})

it("keeps nothing of the columns of a widget that never asked for them, nor what its first screen kept", async () => {
  site({ "v0/saved.json": await file("0.2.0") })
  const before = { order: [1], __columns: { "Table1.Spent": { label: "Dépensé" } } }
  // The second has no settings: Grist would take `{}` for some.
  const saving = documentWith([["custom", { customView: view(ADDRESS, { widgetOptions: before }) }], ["custom", { customView: view(ADDRESS, { widgetOptions: null }) }]], "read table")
  saving.connection.runtime.asksColumns = false
  await (await opened("/widgets/board/v0/")).save(saving.connection)
  expect(JSON.parse((JSON.parse(saving.written()[0]![3].options) as { customView: string }).customView)).toMatchObject({ access: "read table", widgetOptions: { order: [1] } })
  expect(saving.written()[0]![3].options).not.toContain("__columns")
  expect(JSON.parse((JSON.parse(saving.written()[1]![3].options) as { customView: string }).customView)).toMatchObject({ access: "read table", widgetOptions: null })
  // It asks from its first `listColumns()`, whatever this one answers.
  const { runtime } = saving.connection
  await createGristApi(runtime).listColumns("Table1").catch(() => {})
  expect(runtime.asksColumns).toBe(true)
})

it.each<[what: string, rules: Rule[] | null, kept: string[], forms?: boolean[]]>([
  ["a column", [["Table1", "Service,Rate", "-R"]], ["Table1.Spent"]],
  ["a column, with other permissions", [["Table1", "Spent", "+U-CRD"]], ["Table1.Rate"]],
  ["the table", [["Table1", "*", "none"]], []],
  ["every table", [["*", "*", "-CRUDS"]], []],
  ["nothing: they take only writing away, or are on another table, or on no table", [["Table1", "*", "+R-CUD"], ["Table1", "Spent", "-U"], ["Other", "*", "none"], ["*SPECIAL", "AccessRules", "-R"]], ["Table1.Spent", "Table1.Rate"]],
  ["what this person isn't told", null, []],
  ["nothing: they were turned off", [], ["Table1.Spent", "Table1.Rate"]],
  ["nothing, but a form is published", [], [], [false, true]],
  ["nothing: the form isn't published any more", [], ["Table1.Spent", "Table1.Rate"], [false]],
])("keeps no column that the access rules can hide from someone: %s", async (_, rules, kept, forms) => {
  site({ "v0/saved.json": await file("0.2.0") })
  const before = { __columns: { "Table1.Spent": { label: "Before the rule" } } }
  const saving = documentWith([["custom", { customView: view(ADDRESS, { columnsMapping: { Values: [3, 4] }, widgetOptions: before }) }]], "read table", "1.7.22", { rules, forms })
  await (await opened("/widgets/board/v0/")).save(saving.connection)
  const { widgetOptions } = JSON.parse((JSON.parse(saving.written()[0]![3].options) as { customView: string }).customView) as { widgetOptions: { __columns: object } }
  expect(Object.keys(widgetOptions.__columns)).toEqual(kept)
})

it("writes nothing from a damaged file, nor in a Grist that couldn't show it", async () => {
  site({ "v0/saved.json": { ...(await file("0.2.0")), html: `${FILE} ` } })
  const { save } = await opened("/widgets/board/v0/")
  const place: [string, object][] = [["custom", { customView: view(ADDRESS) }]]
  const damaged = documentWith(place)
  await expect(save(damaged.connection)).rejects.toMatchObject({ why: "damaged" })
  const old = documentWith(place, "full", "1.7.10")
  await expect(save(old.connection)).rejects.toMatchObject({ why: "oldGrist" })
  expect([damaged.applyActions, old.applyActions].flatMap((write) => write.mock.calls)).toEqual([])
})

it("says that it was saved at the opening that follows, for the time to read it, and at no later one", async () => {
  const says = async (seconds: number) => {
    await opened({ html: `<p data-saved="${ADDRESS} ${performance.timeOrigin - seconds * 1000}"></p>` })
    render(createElement((await import("../../src/app/blocked-frame")).BlockedFrame))
    return screen.queryByRole("alert") !== null
  }
  expect(await says(16)).toBe(false)
  vi.useFakeTimers()
  expect(await says(14)).toBe(true)
  act(() => void vi.advanceTimersByTime(8000))
  expect(screen.queryByRole("alert")).toBeNull()
})

it("saves by itself only in the place of a page closed without access, just now, and alone in the document", async () => {
  const { justGranted, noteClosing, save } = await opened("/widgets/board/v0/")
  const clock = vi.spyOn(Date, "now").mockReturnValue(0)
  /** What the page opened that long after one closed without access finds, 300 ms into its life. */
  const openedAfter = (gap: number, within?: number) => {
    noteClosing()
    clock.mockReturnValue(Date.now() + gap + 300)
    vi.stubGlobal("performance", { now: () => 300 })
    return justGranted(within)
  }
  expect(justGranted()).toBe(false)
  expect(openedAfter(10)).toBe(true)
  expect(justGranted()).toBe(false)
  // Another document, opened in the same tab: 200 ms at the least in Grist.
  expect(openedAfter(200)).toBe(false)
  // The columns someone has just agreed to are waited for longer: they are for one document (first-screen.tsx).
  expect(openedAfter(200, 1000)).toBe(true)
  // Another person's tab, which nobody is looking at.
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden")
  expect(openedAfter(10)).toBe(false)

  site({ "v0/saved.json": await file("0.2.0") })
  const twice = documentWith([["custom", { customView: view(ADDRESS) }], ["custom", { customView: view(ADDRESS) }]])
  await expect(save(twice.connection, undefined, true)).rejects.toMatchObject({ why: "notFound" })
  expect(twice.applyActions).not.toHaveBeenCalled()
})

it("gives a theme to the site's widgets in one write, at their address or saved, and touches nothing else of theirs nor of anyone's", async () => {
  await opened("/widgets/board/v0/")
  const { applyTheme, documentThemes } = await import("../../src/app/document-theme")
  const saved = { customView: view(ADDRESS), html: FILE.replace('""', `"${ADDRESS} 1"`), chartType: "bar" }
  const chart = { customView: view(`http://localhost:3000/widgets/chart/v0/`, { access: "read table", widgetOptions: null }) }
  const has = { customView: view(ADDRESS, { widgetOptions: { __theme: "T" } }) }
  const places: [string, object][] = [["record", {}], ["creator", saved], ["custom", chart], ["custom", { customView: view("https://other.example/v0/") }], ["creator", { customView: view(""), html: '<p data-saved="nowhere 1">' }], ["custom", has]]
  const giving = documentWith(places)
  // What Grist holds for this widget: settings of its own, not saved yet, then the theme it was just given.
  const held = { getOptions: vi.fn().mockResolvedValueOnce({ order: [2] }).mockResolvedValue({ __theme: "T" }), setOptions: vi.fn() }
  Object.assign(grist, held)
  Object.assign(giving.connection.runtime, { update: vi.fn() })
  expect((await documentThemes()).map(({ theme, weight }) => [theme, weight > 0])).toEqual([[null, true], [null, false], ["T", false]])
  await applyTheme(giving.connection, "T")
  expect(giving.written()).toEqual([
    ["UpdateRecord", "_grist_Views_section", 2, { options: JSON.stringify({ ...saved, customView: view(ADDRESS, { widgetOptions: { order: [1], __theme: "T" } }) }) }],
    ["UpdateRecord", "_grist_Views_section", 3, { options: JSON.stringify({ customView: view("http://localhost:3000/widgets/chart/v0/", { access: "read table", widgetOptions: { __theme: "T" } }) }) }],
  ])
  // Grist's Save keeps both.
  await applyTheme(giving.connection, "T")
  expect(held.setOptions.mock.calls).toEqual([[{ order: [2], __theme: "T" }]])
})

it("offers the newest version of its major, and another major as such; an exact version's address alone follows", async () => {
  const { newerVersions, save } = await opened("/widgets/board/v0/")
  site({ "versions.json": ["1.0.0", "1.0.0-beta.1", "0.10.0", "0.9.0", "0.2.0"].map((version) => ({ version, path: `${version}/` })), "1.0.0/saved.json": await file("1.0.0") })
  const [update, next] = await newerVersions(true)
  expect(update).toEqual({ version: "0.10.0", at: `${BASE}0.10.0/`, major: false })
  expect(next).toEqual({ version: "1.0.0", at: `${BASE}1.0.0/`, major: true })
  expect(await newerVersions(true, ADDRESS, "1.0.0")).toEqual([])
  expect(await newerVersions(true, ADDRESS, "1.0.0-beta.1")).toEqual([{ ...next, major: false }])
  const moving = documentWith([["custom", { customView: view(ADDRESS) }]])
  await save(moving.connection, next)
  const { html, customView } = JSON.parse(moving.written()[0]![3].options) as { html: string; customView: string }
  expect(html).toContain(`data-saved="${ADDRESS} `)
  expect(JSON.parse(customView)).toMatchObject({ url: ADDRESS, columnsMapping: { Title: 3 } })
  // From an exact version's address, to the new one's.
  const exact = documentWith([["custom", { customView: view(`${BASE}0.2.0/`) }]])
  await (await opened("/widgets/board/0.2.0/")).save(exact.connection, next)
  expect(exact.written()[0]![3].options).toContain(`data-saved=\\"${BASE}1.0.0/ `)
  // The catalog's: one address, whatever the number.
  site({ "versions.json": [{ version: "0.3.0", path: "v0/" }] })
  expect(await newerVersions(true)).toEqual([{ version: "0.3.0", at: ADDRESS, major: false }])
  // One number for all of them: told only when it changed this widget, and offered the newest. Who asks is.
  const told = (changed?: unknown, mine = "0.18.0") => {
    site({ "versions.json": [{ version: "0.18.2", path: "v0/", changed }] })
    return newerVersions(false, ADDRESS, mine)
  }
  const newest = [{ version: "0.18.2", at: ADDRESS, major: false }]
  expect(await told("0.18.0")).toEqual([])
  expect(await newerVersions(true, ADDRESS, "0.18.0")).toEqual(newest)
  expect(await told("0.18.1")).toEqual(newest)
  expect(await told("0.18.2")).toEqual(newest)
  expect(await told("0.18.2", "0.18.2")).toEqual([])
  // A site that doesn't say, or says what can't be.
  for (const wrong of [undefined, null, "", 0, {}, "0.18", "none", "0.18.3"]) expect(await told(wrong)).toEqual(newest)
  // A folder hosted alone: what it serves now, a whole page, that only someone who asks waits for.
  site({ "v0/saved.json": await file("0.3.0") })
  expect(await newerVersions(false)).toEqual([])
  expect(await newerVersions(true)).toEqual([{ version: "0.3.0", at: ADDRESS, major: false }])
})
