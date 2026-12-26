#!/usr/bin/env node
// node scripts/real-grist/kit-page.mjs [--out <folder>]: the page without a build (packages/kit), in
// a real Grist that keeps it in the document. A page as it is given runs; a
// mistake says what it is; and what the kit closes is closed, which only a
// browser shows: a policy, a hash, a sandboxed frame.
//
// Build packages/kit first. GRIST_URL takes a Grist already started.

import { createServer } from "node:http"
import { existsSync, mkdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { chromium } from "playwright"

import { apiKey, firstWorkspace, gristApi, openUrl, startGrist, stopGrist } from "../../packages/create-grist-widget/src/grist-local.mjs"

const DIST = join(import.meta.dirname, "../../packages/kit/dist")
const out = process.argv.includes("--out") ? process.argv[process.argv.indexOf("--out") + 1] : null
if (out) mkdirSync(out, { recursive: true })

// The kit's folder, one copy of it with a changed file, and another server, which keeps what reaches it.
const types = { html: "text/html", js: "text/javascript" }
const kit = createServer((request, response) => {
  const [, copy, ...path] = new URL(request.url, "http://x").pathname.split("/")
  const file = join(DIST, ...path)
  if (!existsSync(file)) return response.writeHead(404).end()
  const change = copy === "changed" && /^button-/.test(path.at(-1)) ? "\nwindow.changed = true" : ""
  response.writeHead(200, { "content-type": types[file.split(".").pop()] ?? "text/plain", "access-control-allow-origin": "*" }).end(readFileSync(file, "utf8") + change)
})
const reached = []
const elsewhere = createServer((request, response) => {
  reached.push(request.url)
  response.writeHead(200, { "access-control-allow-origin": "*" }).end("reached")
})
const listen = (server) => new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${server.address().port}`)))
const [kitUrl, elsewhereUrl] = [await listen(kit), await listen(elsewhere)]

const start = readFileSync(join(DIST, "start.html"), "utf8").replace(/https:\/\/gristwidgets\.com\/kit\/[^/]+/, `${kitUrl}/kit`)
const code = (source) => start.replace(/(<script type="text\/grist-widget">)[^]*(<\/script>)/, (_, open, close) => `${open}\n${source}\n${close}`)

const PROBE = `
import { GristPage, useTable } from "grist-widget-sdk/kit"
const seen: Record<string, string> = ((window as any).seen = {})
const attempt = (name: string, act: () => unknown) => Promise.resolve().then(act).then((v) => { seen[name] = String(v) }, () => { seen[name] = "refused" })
const loads = (name: string, element: HTMLImageElement | HTMLScriptElement) => {
  element.onload = () => { seen[name] = "loaded" }
  element.onerror = () => { seen[name] = "refused" }
  element.src = "${elsewhereUrl}/" + name
  document.head.append(element)
}
attempt("fetch", () => fetch("${elsewhereUrl}/fetch").then((r) => r.text()))
attempt("eval", () => (0, eval)("1 + 1"))
loads("image", new Image())
loads("script", document.createElement("script"))
export default function App() { return <GristPage title="Probe">{useTable().rows.length} rows</GristPage> }`

const RICH = `
import * as React from "react"
import { Bar, BarChart, XAxis } from "recharts"
import { AlertTriangle, TruckIcon as Truck } from "lucide-react"
import { addDays, format } from "date-fns"
import { defineGristWidget } from "grist-widget-sdk"
import { add, GristButton, GristFilter, GristList, GristPage, GristValue, shown, useTable } from "grist-widget-sdk/kit"
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

export const widget = defineGristWidget({ title: "Orders", requiredAccess: "full", cells: true })
type Total = { name: string; total: number }
const Late = React.lazy(() => import("@/components/ui/badge").then(({ Badge }) => ({ default: () => <Badge>Late</Badge> })))

export default function App() {
  const { rows } = useTable()
  const [status, setStatus] = React.useState<string | null>(null)
  const totals: Total[] = rows.map((r) => ({ name: shown(r, "Client"), total: r.Price ?? 0 }))
  return (
    <GristPage title={<span className="flex items-center gap-2 text-[17px]"><Truck className="size-4" /> Orders</span>} aside={<GristFilter column="Status" value={status} onChange={setStatus} />}>
      <GristList rows={rows.filter((r) => !status || r.Status === status)}>
        {(r) => (
          <>
            <GristValue row={r} column="Client" strong />
            <GristValue row={r} column="Price" label />
            <span className={cn("rounded-full px-2", r.Price > 100 ? "bg-chart-1/20" : "bg-emerald-200 dark:bg-emerald-900")}>{format(addDays(new Date(r.Due ?? "2026-01-01"), 1), "yyyy-MM-dd")}</span>
            <GristButton row={r} set={{ Tags: add("Urgent") }}><AlertTriangle /> Urgent</GristButton>
            <React.Suspense fallback={null}><Late /></React.Suspense>
          </>
        )}
      </GristList>
      <Tabs defaultValue="chart">
        <TabsList><TabsTrigger value="chart">Chart</TabsTrigger><TabsTrigger value="other">Other</TabsTrigger></TabsList>
        <TabsContent value="chart"><BarChart width={420} height={160} data={totals}><XAxis dataKey="name" /><Bar dataKey="total" fill="var(--chart-1)" isAnimationActive={false} /></BarChart></TabsContent>
        <TabsContent value="other">Nothing</TabsContent>
      </Tabs>
      <TooltipProvider><Tooltip><TooltipTrigger render={<Button variant="ghost" />}>Help</TooltipTrigger><TooltipContent>Tip</TooltipContent></Tooltip></TooltipProvider>
      <Dialog><DialogTrigger render={<Button variant="outline" />}>Details</DialogTrigger><DialogContent><DialogTitle>All of them</DialogTitle></DialogContent></Dialog>
    </GristPage>
  )
}`

/** What the start page says to do for what the kit has no part for. */
const WAY_OUT = `
import { useEffect } from "react"
import { useGrist } from "grist-widget-sdk"
import { GristPage, useTable } from "grist-widget-sdk/kit"
export default function App() {
  const w = useGrist()
  const { rows, loading, reload } = useTable("Table1")
  useEffect(() => {
    if (!loading && !rows.some((r) => r.A === "added")) w.getTable("Table1").create({ fields: { A: "added" } }).then(reload)
  }, [loading])
  return <GristPage title="Other">{rows.map((r) => <p key={r.id}>{r.A}</p>)}</GristPage>
}`

/** A call to the document's own Grist, whatever address Grist's own files come from. */
const OWN_GRIST = `
import { useEffect, useState } from "react"
import { useGrist } from "grist-widget-sdk"
import { GristPage } from "grist-widget-sdk/kit"
export default function App() {
  const w = useGrist()
  const [said, setSaid] = useState("")
  const from = document.baseURI.startsWith(location.ancestorOrigins[0]) ? "its own address" : "another address"
  useEffect(() => void w.fetchWithAuth("/tables").then((r) => setSaid("answered " + r.status), (e) => setSaid(e.message)), [])
  return <GristPage title="Own">{said}, with files from {from}</GristPage>
}`

const alert = /** What the page says went wrong. */ (text) => ({ alert: text })
const USES_BUTTON = `import { Button } from "@/components/ui/button"\nimport { Calendar } from "@/components/ui/calendar"\nexport default function App() { return <Button>{typeof Calendar}</Button> }`
/** The start page, for the column this document has. */
const ofClients = start.replaceAll('column="A"', 'column="Client"')
/** Each page, and what it shows. */
const PAGES = {
  "the start page": [ofClients, "Durand"],
  "a page of many parts": [code(RICH), "Late"],
  "with Grist's own plugin file": [`<script src="grist-plugin-api.js"></script>\n${ofClients}`, "Durand"],
  "another table, written through useGrist()": [code(WAY_OUT), "added"],
  "what the page may reach": [code(PROBE), "2 rows"],
  "its own Grist, whose files come from another address": [code(OWN_GRIST), "answered 200, with files from another address"],
  "a column that isn't there": [start, alert('There is no column "A"')],
  "a part that isn't there": [code('import { Foo } from "@/components/ui/foo"\nexport default () => <Foo />'), alert('"@/components/ui/foo" isn\'t in the kit.')],
  "a mistake in the code": [code("export default function App() {\n  return <p>{a b}</p>\n}"), alert("The widget's code has a mistake.")],
  "a mistake the browser finds": [code("export default function App() {\n  const a = 1\n  const a = 2\n  return <p>{a}</p>\n}"), alert("mistake on line 4")],
  "a wrong hash": [start.replace(/integrity="sha384-..../, 'integrity="sha384-AAAA'), alert("The kit did not load")],
  "a file that was changed": [code(USES_BUTTON).replace(`${kitUrl}/kit/`, `${kitUrl}/changed/`), alert("Failed to fetch dynamically imported module")],
}

const container = process.env.GRIST_URL ? null : `kit-page-${process.pid}`
const grist = process.env.GRIST_URL ?? (await startGrist({ container, port: 8874 }))
let failures = 0
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
try {
  const api = gristApi(grist, await apiKey(grist))
  const docId = await api("POST", `/api/workspaces/${await firstWorkspace(api)}/docs`, { name: "Kit" })
  const apply = async (...actions) => (await api("POST", `/api/docs/${docId}/apply`, actions)).retValues
  const choices = (...names) => JSON.stringify({ choices: names })
  const columns = { Client: { type: "Text" }, Price: { type: "Numeric" }, Due: { type: "Date" }, Status: { type: "Choice", widgetOptions: choices("New", "Ready") }, Tags: { type: "ChoiceList", widgetOptions: choices("Urgent", "Fragile") } }
  await api("POST", `/api/docs/${docId}/tables`, { tables: [{ id: "Orders", columns: Object.entries(columns).map(([id, fields]) => ({ id, fields: { label: id, ...fields } })) }] })
  await api("POST", `/api/docs/${docId}/tables/Orders/records`, { records: [{ Client: "Durand", Price: 1234.5, Due: 1767571200, Status: "New" }, { Client: "Bernard", Price: 12.5, Status: "Ready", Tags: ["L", "Fragile"] }].map((fields) => ({ fields })) })
  const tables = (await api("GET", `/api/docs/${docId}/tables/_grist_Tables/records`)).records
  const orders = tables.find(({ fields }) => fields.tableId === "Orders").id

  for (const [name, [html, shows]] of Object.entries(PAGES)) {
    const [{ viewRef, sectionRef }] = await apply(["CreateViewSection", orders, 0, "creator", null, null])
    await apply(["UpdateRecord", "_grist_Views_section", sectionRef, { options: JSON.stringify({ html, customView: JSON.stringify({ mode: "url", url: null, access: "full", renderAfterReady: false }) }) }])
    const page = await browser.newPage({ viewport: { width: 1200, height: 900 } })
    // What APP_STATIC_URL does to Grist's page, as on getgrist.com: its base is where its files are, not where the document is.
    if (html.includes("answered "))
      await page.addInitScript((files) => {
        new MutationObserver((_, watch) => {
          const base = parent === window && document.querySelector("base")
          if (!base) return
          watch.disconnect()
          base.href = files + new URL(base.href).pathname
        }).observe(document, { childList: true, subtree: true })
      }, grist.replace("localhost", "127.0.0.1"))
    await page.goto(openUrl(grist, docId, viewRef))
    const read = () =>
      Promise.all(
        page.frames().slice(1).map((frame) => frame.evaluate(() => ({ alert: document.querySelector("[role=alert]")?.textContent ?? (document.getElementById("root") ? null : document.body.innerText.trim() || null), text: document.getElementById("root")?.innerText ?? "", seen: window.seen, changed: window.changed })).catch(() => null)),
      ).then((all) => all.find((one) => one && (one.alert || one.text)))
    const right = (one) => (typeof shows === "string" ? !one.alert && one.text.includes(shows) : one.alert !== null && one.alert.includes(shows.alert)) && !one.changed
    let last
    for (let i = 0; i < 100 && !(last && right(last)); i++) {
      await page.waitForTimeout(100)
      last = (await read()) ?? last
    }
    if (PAGES[name][0].includes("window as any).seen")) {
      await page.waitForTimeout(1000)
      last = await read()
      const seen = last?.seen ?? {}
      if (["fetch", "eval", "image", "script"].some((what) => seen[what] !== "refused") || reached.length) last = { ...last, alert: `not closed: ${JSON.stringify(seen)}, ${reached}` }
    }
    const ok = !!last && right(last)
    if (!ok) failures++
    console.log(`${ok ? "ok" : "FAILED"}  ${name}${ok ? (last.alert ? `: ${last.alert.slice(0, 160)}` : "") : `: ${JSON.stringify(last)?.slice(0, 600)}`}`)
    if (out) await page.screenshot({ path: join(out, `${name.replace(/\W+/g, "-")}.png`) })
    await page.close()
  }
} finally {
  await browser.close()
  kit.close()
  elsewhere.close()
  if (container) stopGrist(container)
}
process.exit(failures ? 1 : 0)
