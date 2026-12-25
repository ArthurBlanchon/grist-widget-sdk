// Clicks every kind of link in a widget saved in a real Grist's document: links-probe.mjs <chromium|firefox> <name>=<dist dir or .html>...
import fs from "node:fs"
import path from "node:path"
import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"
const R = process.env.REPO ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
const g = await import(R + "/packages/create-grist-widget/src/grist-local.mjs")
const pw = createRequire(R + "/package.json")("playwright")
const [name, ...builds] = process.argv.slice(2), PORT = 8822, GRIST = `http://localhost:${PORT}`, CONTAINER = "bac-links-probe"
const bake = (dir) => { if (dir.endsWith(".html")) return fs.readFileSync(dir, "utf8")
  const rd = (f) => fs.readFileSync(`${dir}/${f}`, "utf8"), A = fs.readdirSync(dir + "/assets"), one = (x) => rd("assets/" + A.find((f) => f.endsWith(x)))
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>${one(".css").replace(/@font-face\s*\{[^}]*\}/g, "")}</style></head><body><div id="root"></div><script src="grist-plugin-api.js"></script><script type="module">${one(".js").replace(/<\/script/g, "<\\/script").replace(/<!--/g, "<\\!--")}</script></body></html>` }
if (process.env.BAKE) { fs.writeFileSync(process.env.BAKE, bake(builds[0])); process.exit(0) }
const browser = await pw[name].launch(name === "chromium" && fs.existsSync("/opt/pw-browsers/chromium") ? { executablePath: "/opt/pw-browsers/chromium" } : {})
console.log(`PROBE ${name} ${browser.version()}`)
for (const version of (process.env.VERSIONS ?? "1.7.22,1.7.23").split(",")) {
  await g.startGrist({ container: CONTAINER, port: PORT, image: `${process.env.REGISTRY ?? ""}gristlabs/grist:${version}` })
  try {
    const api = g.gristApi(GRIST, await g.apiKey(GRIST)), ws = await g.firstWorkspace(api), act = (d, ...a) => api("POST", `/api/docs/${d}/apply`, a)
    for (const build of builds) try {
      const [label, dir] = build.split("="), ex = await g.readWidgetExports(`${R}/widgets/record-editor`, { demo: true })
      const d = await g.createDocument(api, ws, `links ${label}`, ex.options, "http://localhost:1/", ex.demo)
      const [s] = (await api("GET", `/api/docs/${d.docId}/sql?q=${encodeURIComponent("select id, options from _grist_Views_section where options like '%customView%'")}`)).records.map((r) => r.fields)
      const o = JSON.parse(s.options), cv = JSON.parse(o.customView)
      await act(d.docId, ["UpdateRecord", "_grist_Views_section", s.id, { parentKey: "creator", options: JSON.stringify({ ...o, html: bake(dir), customView: JSON.stringify({ ...cv, url: null }) }) }])
      const c = await browser.newContext({ viewport: { width: 1500, height: 950 }, locale: "en-US", acceptDownloads: true }), p = await c.newPage(); p.setDefaultTimeout(8000)
      const seen = []; p.on("pageerror", (e) => seen.push("UNCAUGHT " + (e.name ?? "") + " " + String(e.message ?? e).slice(0, 60))); c.on("page", () => seen.push("a tab opens")); p.on("download", (x) => seen.push("saves " + x.suggestedFilename()))
      await p.goto(g.openUrl(GRIST, d.docId, d.viewId)); let f
      for (let i = 0; i < 100 && !f; i++) { await p.waitForTimeout(250); for (const x of p.frames()) if (x !== p.mainFrame() && (await x.evaluate(() => !!document.querySelector("#root")?.innerText?.trim()).catch(() => 0))) f = x }
      if (!f) { console.log(`PROBE ${version} ${label}: NO WIDGET`); continue }
      await p.waitForTimeout(1500); await p.locator(".test-onboarding-close").first().click({ timeout: 1500 }).catch(() => {})
      const frame = await p.evaluate(() => { const i = document.querySelector("iframe.custom_view"); return `sandbox="${i.getAttribute("sandbox")}" allow="${i.getAttribute("allow")}"` })
      console.log(`PROBE == ${name}, Grist ${version}, ${label}: ${frame}`)
      const secret = await f.evaluate(async (GRIST) => {
        const { token, baseUrl } = await grist.docApi.getAccessToken({ readOnly: true })
        window.clip = []; const write = navigator.clipboard?.writeText.bind(navigator.clipboard)
        if (write) navigator.clipboard.writeText = (t) => write(t).then(() => void clip.push("copied " + t), (e) => { clip.push("copy refused"); throw e })
        const file = baseUrl + "/attachments/1/download", box = document.createElement("div"); box.id = "probe"
        box.style.cssText = "position:fixed;inset:0 0 auto 0;z-index:99999;background:#fff;display:flex;flex-wrap:wrap;gap:12px;padding:8px"
        box.innerHTML = `<a id="blank" href="https://example.com/plan" target="_blank">blank</a><a id="mail" href="mailto:a@example.com">mail</a>
          <button id="open">open</button><button id="noopener">noopener</button><button id="relative">relative</button>
          <svg width="60" height="20"><a id="svg" href="https://example.com/node" target="_blank"><text y="14">svg</text></a></svg><svg width="60" height="20"><a id="xlink" xlink:href="https://example.com/old" target="_blank"><text y="14">xlink</text></a></svg>
          <a id="signed" href="${file}?auth=${token}" download>signed</a><a id="xlsx" href="${baseUrl}/download/xlsx?tableId=Interventions&amp;auth=${token}" download>xlsx</a>
          <a id="both" href="${file}?auth=${token}" download target="_blank">both</a><a id="blob" download="a.txt" data-address="${file}">blob</a>
          <button id="made">made</button><button id="dispatched">dispatched</button><button id="returned">returned</button>
          <a id="preview" href="${GRIST}/status" target="preview">preview</a><iframe name="preview" width="90" height="30"></iframe>`
        document.body.append(box); const on = (id, fn) => (document.getElementById(id).onclick = fn), link = (o) => Object.assign(document.createElement("a"), o), blob = URL.createObjectURL(new Blob(["x"], { type: "text/plain" })); document.getElementById("blob").href = blob
        on("open", () => void window.open("https://example.com/map", "_blank")); on("noopener", () => void window.open("https://example.com/map", "_blank", "noopener")); on("relative", () => void window.open("//example.com/map"))
        on("made", () => link({ href: blob, download: "made.txt" }).click()); on("dispatched", () => link({ href: blob, download: "dispatched.txt" }).dispatchEvent(new MouseEvent("click")))
        on("returned", () => { let r; try { r = String(window.open("https://example.com/map")) } catch (e) { r = "threw " + e.name } clip.push("the caller gets " + r) })
        return [token, baseUrl]
      }, GRIST)
      const notice = f.locator("body > p[role=alert]")
      const click = async (what, loc) => { seen.length = 0; await f.evaluate(() => void (clip.length = 0)); await loc.click(); await p.waitForTimeout(700)
        const said = await notice.innerText({ timeout: 300 }).catch(() => null); console.log(`PROBE   ${what.padEnd(11)} ${[...seen, ...(await f.evaluate(() => clip))].join(", ") || "-"}`.replaceAll(secret[0], "THE-TOKEN").replaceAll(secret[1], "<doc>") + ` | ${said ? `says "${said.replaceAll(secret[0], "THE-TOKEN").replaceAll(secret[1], "<doc>")}"` : "SAYS NOTHING"}`) }
      for (const id of ["blank", "mail", "open", "noopener", "relative", "returned", "svg", "xlink", "signed", "xlsx", "both", "blob", "made", "dispatched"]) if (id !== "xlsx" || version === "1.7.22") await click(id, f.locator("#" + id))
      await click("preview", f.locator("#preview")); console.log("PROBE               the frame inside shows:", f.childFrames().filter((x) => x.name() === "preview").map((x) => x.url()).join())
      // Over a dialog that stops the page's clicks: the address stays when it is clicked.
      await f.locator("#blank").click(); await p.waitForTimeout(500); await f.evaluate(() => void (document.body.style.pointerEvents = "none"))
      const at = await notice.boundingBox({ timeout: 1000 }).catch(() => null); if (at) await p.mouse.click(at.x + at.width - 30, at.y + at.height / 2); await p.waitForTimeout(400); console.log("PROBE   clicked over a dialog, the notice is", at && (await notice.count()) ? "still there" : "GONE"); await f.evaluate(() => { document.body.style.pointerEvents = ""; document.getElementById("probe").remove() })
      // The SDK's own link, in the alert of a refused write.
      // Grist's own panel over a saved widget that threw, which covers it.
      const errors = await p.evaluate(() => { const all = document.querySelectorAll(".test-widget-creator-error"); all.forEach((e) => e.remove()); return all.length }); if (errors) console.log("PROBE   Grist shows its error panel over the widget")
      await act(d.docId, ["ModifyColumn", "Interventions", "Title", { isFormula: true, formula: "'x'" }]); await f.locator("form input:not([type=file])").first().fill("Refused"); await f.getByRole("button", { name: "Save" }).click(); await p.waitForTimeout(1500)
      await click("report", f.getByRole("link", { name: "Report a problem" }).first()).catch((e) => console.log("PROBE   report      ", e.message.split("\n")[0]))
      await p.screenshot({ path: `${process.env.SHOTS ?? "."}/probe-${name}-${version}-${label}.png` }); await c.close()
    } catch (e) { console.log("PROBE   STOPPED:", e.message.slice(0, 300)) }
  } finally { g.stopGrist(CONTAINER) }
}
await browser.close(); process.exit(0)
