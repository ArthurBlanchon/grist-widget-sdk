#!/usr/bin/env node
// pnpm preview:live <widget>
//
// A catalog widget, rebuilt on every save and uploaded to a Cloudflare
// Pages project of its own, for someone away from this machine: set
//   https://<widget>.<project>.pages.dev/widget/
// once as a custom widget's URL in a Grist document, and it reloads itself
// there a few seconds after each edit. Its demo page, in grist-static, is
//   https://<widget>.<project>.pages.dev/
// A preview, not a release: nothing here reaches gristwidgets.com, and a
// release is still proven in a real Grist (`pnpm e2e:grist`, ADR 0002).
//
// Needs LIVE_PAGES_PROJECT (a Direct Upload Pages project) and
// CLOUDFLARE_ACCOUNT_ID, of a Cloudflare account holding nothing else:
// a Pages token can't be narrowed to one project, so one on the site's
// account could change gristwidgets.com without a release. The token is
// CLOUDFLARE_API_TOKEN; in a cloud session it stays out of the machine:
// the network proxy adds it to requests to api.cloudflare.com, and
// wrangler gets a stand-in.

import { spawn } from "node:child_process"
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { demoDocument, demoPage, ROOT, viteFor, widgetDir } from "./preview.mjs"

const WRANGLER = "wrangler@4.171.1"
const POLL_MS = 1000

const slug = process.argv[2]
const dir = widgetDir(slug)
const project = process.env.LIVE_PAGES_PROJECT
if (!project || !process.env.CLOUDFLARE_ACCOUNT_ID) {
  console.error("preview:live needs LIVE_PAGES_PROJECT (a Direct Upload Pages project) and CLOUDFLARE_ACCOUNT_ID")
  process.exit(2)
}
if (/^gristwidgets-(prod|dev)$/.test(project)) {
  console.error(`preview:live: ${project} is the site's project; previews go to a Cloudflare account of their own`)
  process.exit(2)
}

const out = join(ROOT, ".preview", slug)
rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
const { bytes, title } = demoDocument(slug)
writeFileSync(join(out, "demo.grist"), bytes)
// grist-static from gristwidgets.com, as a scaffold's demo page loads it.
writeFileSync(join(out, "index.html"), demoPage({ title, widget: "widget/" }))
writeFileSync(join(out, "_headers"), "/widget/version.json\n  Cache-Control: no-store\n")

// The widget keeps its own CSP (script-src 'self', connect-src 'self'):
// the reload check is a file beside it, reading version.json beside it.
const selfReload = `/* preview:live: reload when a newer build is uploaded. */
(function () {
  var current = document.currentScript.dataset.build;
  async function check() {
    try {
      var res = await fetch("version.json?ts=" + Date.now(), { cache: "no-store" });
      var data = res.ok ? await res.json() : null;
      if (data && data.build && data.build !== current) {
        var url = new URL(location.href);
        url.searchParams.set("__live", data.build); // a new URL: no cached page
        location.replace(url.toString()); // keeps Grist's own query parameters
      }
    } catch (e) { /* mid-upload or offline: try again */ }
  }
  setInterval(check, ${POLL_MS});
})();
`

function stamp() {
  const build = Date.now().toString(36)
  const widget = join(out, "widget")
  const index = join(widget, "index.html")
  const tag = `<script src="./self-reload.js" data-build="${build}"></script>`
  const html = readFileSync(index, "utf8").replace(/<script src="\.\/self-reload\.js"[^>]*><\/script>\n?/g, "")
  writeFileSync(index, html.replace("</body>", `${tag}\n</body>`))
  writeFileSync(join(widget, "self-reload.js"), selfReload)
  writeFileSync(join(widget, "version.json"), JSON.stringify({ build }))
}

let wanted = false
let running = false
async function upload() {
  wanted = true
  if (running) return
  running = true
  while (wanted) {
    wanted = false
    const started = Date.now()
    const code = await new Promise((done) => {
      const child = spawn(
        "pnpm",
        ["dlx", WRANGLER, "pages", "deploy", out, "--project-name", project, "--branch", slug, "--commit-dirty=true"],
        {
          cwd: ROOT, // the workspace's pnpm settings, its minimumReleaseAge included
          stdio: ["ignore", "ignore", "inherit"],
          env: { ...process.env, CLOUDFLARE_API_TOKEN: process.env.CLOUDFLARE_API_TOKEN || "set-by-the-proxy", WRANGLER_SEND_METRICS: "false" },
        },
      )
      child.on("close", done)
    })
    const seconds = ((Date.now() - started) / 1000).toFixed(1)
    console.log(code === 0 ? `uploaded in ${seconds} s` : `upload failed (exit ${code}); the next save tries again`)
  }
  running = false
}

const { build } = await viteFor(dir)
const watcher = await build({
  root: dir,
  configFile: join(dir, "vite.config.ts"),
  logLevel: "warn",
  build: { outDir: join(out, "widget"), emptyOutDir: true, watch: {} },
})
// A failed build (Vite logs it) still ends with END: upload only after a
// BUNDLE_END, so the widget stays on its last good build.
let built = false
watcher.on("event", (event) => {
  if (event.code === "START") built = false
  else if (event.code === "BUNDLE_END") built = true
  else if (event.code === "END" && built) {
    stamp()
    void upload()
  }
})

const host = `https://${slug}.${project}.pages.dev`
console.log(`${slug}, rebuilt on each save and uploaded:`)
console.log(`  the widget, for a custom widget in a Grist document:  ${host}/widget/`)
console.log(`  its demo page, in grist-static:                       ${host}/`)
console.log("Ctrl-C stops.")
