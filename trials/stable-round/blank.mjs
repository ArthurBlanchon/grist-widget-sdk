// node blank.mjs <chromium|firefox|webkit> <times> [variant…]: a bare page (no Grist) with one frame at an old address that leads to /v0/: is what it leads to ever laid out?
import http from "node:http"; import { browser, sleep, ORIGIN } from "./lib.mjs"
const [bn, times, ...only] = process.argv.slice(2), HEAD = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Moved</title>`, TO = `${ORIGIN}/widgets/gantt/v0/`
// The page an old address gives, in several forms. Served from this script's own port: only where it leads is the site's
const OLD = {
  today: `${HEAD}<script>location.replace("${TO}" + location.search + location.hash)</script></head><body><p>This widget is now <a href="${TO}">at one address</a>.</p></body></html>`,
  bottom: `${HEAD}</head><body><p>This widget is now <a href="${TO}">at one address</a>.</p><script>location.replace("${TO}" + location.search + location.hash)</script></body></html>`,
  loaded: `${HEAD}<script>addEventListener("load", () => location.replace("${TO}" + location.search + location.hash))</script></head><body><p>This widget is now <a href="${TO}">at one address</a>.</p></body></html>`,
  // It goes on once it has a size itself: the browser then knows that the frame is shown
  size: `${HEAD}<script>new ResizeObserver(([{ contentRect }], seen) => { if (contentRect.width) { seen.disconnect(); location.replace("${TO}" + location.search + location.hash) } }).observe(document.documentElement)</script></head><body><p>This widget is now <a href="${TO}">at one address</a>.</p></body></html>`,
  refresh: `${HEAD}<meta http-equiv="refresh" content="0; url=${TO}"></head><body><p>This widget is now <a href="${TO}">at one address</a>.</p></body></html>`,
  real: null,
  direct: null,
}
const srv = http.createServer((q, r) => { const u = new URL(q.url, "http://x"), v = u.pathname.slice(1); r.setHeader("content-type", "text/html"); if (v.startsWith("old-")) return r.end(OLD[v.slice(4)])
  const [form, name] = v.split("/")
  // busy30: the frame is put in the page by a script that then works for 30 ms, so that the page is laid out later. Nothing is ever hidden
  if (form.startsWith("busy")) return r.end(`<!doctype html><body><script>onload = () => { const f = document.createElement("iframe"); f.style = "width:900px;height:600px"; f.src = "${name === "direct" ? TO : name === "real" ? `${ORIGIN}/widgets/gantt/0.7.0/` : `http://127.0.0.1:8633/old-${name}`}"; document.body.append(f); const t = performance.now(); while (performance.now() - t < ${form.slice(4)}); }</script>`)
  r.end(`<!doctype html><body><iframe style="width:900px;height:600px${form === "hidden" ? ";visibility:hidden" : form.startsWith("late") ? ";display:none" : ""}" src="${name === "direct" ? TO : name === "real" ? `${ORIGIN}/widgets/gantt/0.7.0/` : `http://127.0.0.1:8633/old-${name}`}"></iframe><script>${form.startsWith("late") ? `setTimeout(() => { document.querySelector("iframe").style.display = "" }, ${form.slice(4)})` : form === "hidden" ? `addEventListener("message", () => { document.querySelector("iframe").style.visibility = "visible" }); setTimeout(() => { document.querySelector("iframe").style.visibility = "visible" }, 400)` : ""}</script>`) }).listen(8633)
const b = await browser(bn), p = await (await b.newContext()).newPage()
for (const form of (process.env.FORM ?? "hidden,plain").split(",")) for (const name of Object.keys(OLD)) { if (only.length && !only.includes(name)) continue; let blank = 0; const T = Date.now(); for (let i = 0; i < +times; i++) { await p.goto(`http://localhost:8633/${form}/${name}`, { waitUntil: "commit" }); let ok = false; const t0 = Date.now(); while (!ok && Date.now() - t0 < 2500) { for (const f of p.frames().slice(1)) if (f.url().includes("/v0/")) ok = await f.evaluate(() => document.readyState === "complete" && !!document.getElementById("root")?.getBoundingClientRect().width).catch(() => false); await sleep(30) } if (!ok) blank++ } console.log(`${bn} | frame ${form} | old address: ${name} | ${blank} blank of ${times}, ${Math.round((Date.now() - T) / times)} ms each`) }
await b.close(); process.exit(0)
