import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module"
export const R = `${import.meta.dirname}/../..`, H = import.meta.dirname, GRIST = process.env.GRIST ?? "23", BASE = `http://localhost:${{ 23: 8631, 10: 8641 }[GRIST]}`, ORIGIN = `http://127.0.0.1:${process.env.SITE_PORT ?? 8632}`, V = "1.7." + GRIST
export const G = await import(R + "/packages/create-grist-widget/src/grist-local.mjs"), { pinnedPluginApi } = await import(R + "/packages/create-grist-widget/src/plugin-api.mjs"), SITE = JSON.parse(fs.readFileSync(`${H}/site.json`))
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), key = await G.apiKey(BASE), api = G.gristApi(BASE, key), ws = await G.firstWorkspace(api)
const J = (f) => ({ get: () => (fs.existsSync(path.join(H, f)) ? JSON.parse(fs.readFileSync(path.join(H, f))) : {}), set: (k, v) => { const all = J(f).get(); all[k] = v; fs.writeFileSync(path.join(H, f), JSON.stringify(all, null, 1)) } })
export const docs = J(`docs-${GRIST}-${process.env.SET ?? "all"}.json`), use = (slug, at) => fetch(`${ORIGIN}/use?${slug}=${at}`), address = (slug, folder = "v0") => `${ORIGIN}/widgets/${slug}/${folder}/`
export const sql = async (docId, q) => (await api("GET", `/api/docs/${docId}/sql?q=${encodeURIComponent(q)}`)).records.map((r) => r.fields)
export const apply = (docId, ...a) => api("POST", `/api/docs/${docId}/apply?noparse=1`, a)
const pw = createRequire("/opt/node22/lib/node_modules/")("playwright"), { chromium } = createRequire(R + "/package.json")("playwright")
export const browser = (n = "chromium") => (n === "chromium" ? chromium.launch({ executablePath: "/opt/pw-browsers/chromium" }) : pw[n].connect("ws://127.0.0.1:9777/"))
/** The document's last state: it changes at every write, whatever it is of. */
export const state = async (docId) => { const { states } = await api("GET", `/api/docs/${docId}/states`); return `${states[0].n} ${states[0].h.slice(0, 8)}` }
const section = async (d) => (await sql(d.docId, `select parentKey k, options o from _grist_Views_section where id=${d.sectionRef}`))[0]
/** What the section holds: where the widget is, its settings, its columns, its access. */
export const held = async (d) => { const { k, o } = await section(d), x = JSON.parse(o), v = JSON.parse(x.customView); return { where: k === "creator" ? `document ${x.html?.match(/data-version="([\d.]+)"/)?.[1]}` : "address", widgetOptions: v.widgetOptions ?? null, columnsMapping: v.columnsMapping ?? null, access: v.access } }
export const change = async (d, view) => { const { o } = await section(d), x = JSON.parse(o); x.customView = JSON.stringify({ ...JSON.parse(x.customView), ...view }); await apply(d.docId, ["UpdateRecord", "_grist_Views_section", d.sectionRef, { options: JSON.stringify(x) }]) }
/** Every table's rows. */
export const rows = async (docId) => { const out = {}; for (const { tableId } of await sql(docId, "select tableId from _grist_Tables where tableId <> ''")) out[tableId] = await api("GET", `/api/docs/${docId}/tables/${tableId}/data`); return JSON.stringify(out) }
export const tidy = async (p) => { await p.addStyleTag({ content: "[class*=test-behavioral-prompt]{display:none!important}" }).catch(() => {}); await p.getByText(/Modification des données|Édition|Editing Data/).first().waitFor({ timeout: 2500 }).then(() => p.keyboard.press("Escape"), () => {}); await p.evaluate(() => { document.querySelector(".test-onboarding-popup")?.parentElement?.remove() }).catch(() => {})
  await p.locator(".test-onboarding-close, .test-gristdoc-tour-close, .test-welcome-tour-close").first().click({ timeout: 1200 }).catch(() => {}); await p.evaluate(() => { for (const e of [...document.querySelectorAll("body > div, body > div > div")]) { const c = getComputedStyle(e); if (c.position === "fixed" && !e.innerText.trim() && !e.querySelector("iframe") && e.getBoundingClientRect().width > 600) e.remove() } }).catch(() => {}) }
export async function open(b, d, { w = 1500, h = 850, theme = "light", locale = "fr-FR", storage, visitor = false, widget = true } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, locale, timezoneId: visitor ? "UTC" : "Europe/Paris", storageState: storage })
  // 0.1.0 loads the plugin API from docs.getgrist.com: here, the copy the later versions ship
  if (!process.env.NO_ROUTE) await ctx.route("https://docs.getgrist.com/grist-plugin-api.js", (r) => r.fulfill({ contentType: "text/javascript", body: pinnedPluginApi().bytes }))
  const p = await ctx.newPage(); p.said = []; p.on("console", (m) => m.type() === "error" && p.said.push(m.text().slice(0, 200))); p.on("pageerror", (e) => p.said.push("PAGE " + e.message.slice(0, 200)))
  const at = `/doc/${d.docId}/p/${d.viewId}?themeAppearance=${theme}&themeSyncWithOs=false`; await p.goto(visitor ? BASE + at : `${BASE}/login?next=${encodeURIComponent(at)}`); await tidy(p); const f = widget ? await frame(p) : null; await sleep(700); return { p, f, ctx } }
/** The page's one widget, at its address or in the document, once Grist has stopped loading it: it opens it a second time after the widget declares its columns. */
export async function frame(p, ms = 30000) { let was = null, since = 0; const t0 = Date.now(); while (Date.now() - t0 < ms) { let ok = null, f; for (f of p.frames().slice(1)) if ((ok = await f.evaluate(() => { window.seen ??= Math.random(); return !!document.getElementById("root") && document.body.innerText.trim().length > 20 && window.seen }).catch(() => null))) break; if (ok && ok === was) { if (Date.now() - since > 1500) return f } else { was = ok; since = Date.now() } await sleep(100) } throw new Error("no widget") }
/** Which version runs, and from where; what it says; whether it shows its first screen. */
export const which = (f) => f.evaluate(() => ({ version: document.documentElement.dataset.version ?? "before 0.18", from: origin === "null" ? "document" : "address", first: /Utiliser ces colonnes|Use these columns/.test(document.body.innerText) }))
export const iframe = (p) => p.locator("iframe.custom_view, iframe[src*='/widgets/']").first()
/** Grist's own "Save" of the section, for everyone; its first-use bubble may lie over it. */
export async function saveSection(p) { const s = p.locator(".test-section-menu-small-btn-save"); await s.first().waitFor({ timeout: 5000 }); await s.first().dispatchEvent("click"); await sleep(900); return s.count() }
export async function openConfiguration(p) { await p.locator(".test-section-menu-viewLayout").first().click(); await p.locator(".test-section-open-configuration").first().click({ timeout: 4000 }); await sleep(700) }
export const gearOf = (f) => f.getByRole("button", { name: /^(Réglages|Paramètres)/ }).first()
/** What can be acted on in the widget: role, name, value. */
export const controls = (f) => f.evaluate(() => [...document.querySelectorAll("button,input,select,[role=switch],[role=combobox]")].filter((e) => e.offsetParent).map((e) => `${e.getAttribute("role") ?? e.tagName.toLowerCase()}:${e.getAttribute("aria-label") || e.labels?.[0]?.textContent || e.textContent}${e.value ? "=" + e.value : ""}${e.getAttribute("aria-checked") ? "=" + e.getAttribute("aria-checked") : ""}${e.getAttribute("aria-pressed") ? "=" + e.getAttribute("aria-pressed") : ""}`))
/** Waits until `test` gives something, and gives it. */
export async function until(test, ms = 15000, what = "it") { const t0 = Date.now(); for (;;) { const x = await test().catch(() => null); if (x) return x; if (Date.now() - t0 > ms) throw new Error(`never: ${what}`); await sleep(150) } }
/** One step: what it gives, or why it failed; the next one still runs. */
export const steps = (who) => async (name, run) => { try { console.log(`${who} | ${name} | ${await run()}`) } catch (e) { console.log(`${who} | ${name} | FAILED ${String(e.message).split("\n")[0].slice(0, 260)}`) } }
