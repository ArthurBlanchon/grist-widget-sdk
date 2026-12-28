// The core of `pnpm preview`, with no platform in it: a catalog widget's
// preview as a folder of static files (previewSite), and the helpers its
// targets share (scripts/preview/targets/).

import { execFileSync } from "node:child_process"
import { createReadStream, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { createServer } from "node:http"
import { createRequire } from "node:module"
import { extname, join, normalize, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"

import { demoPageHtml, GRIST_STATIC_BASE } from "../../packages/create-grist-widget/src/demo-page.mjs"

export const ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)))

/** The catalog widget `slug`'s folder; exits with a message when there is none. */
export function widgetDir(slug) {
  // A plain name: it becomes a folder under .preview/ (emptied first), a
  // Pages branch and a host name.
  const named = /^[a-z0-9][a-z0-9-]*$/.test(slug ?? "")
  const dir = join(ROOT, "widgets", named ? slug : "_")
  if (!named || !existsSync(join(dir, "vite.config.ts"))) {
    console.error(`usage: <command> <widget>, one of widgets/*: no catalog widget "${slug ?? ""}"`)
    process.exit(2)
  }
  return dir
}

/**
 * The widget's demo document and title, as its last release made them
 * (widgets-dist's <slug>/demo/). A widget never released has none yet:
 * `pnpm e2e:grist` makes one with Docker.
 */
export function demoDocument(slug) {
  const git = (...args) => execFileSync("git", args, { cwd: ROOT, maxBuffer: 64 << 20 })
  try {
    git("rev-parse", "--verify", "-q", "origin/widgets-dist")
  } catch {
    git("fetch", "-q", "origin", "widgets-dist")
  }
  try {
    const bytes = git("show", `origin/widgets-dist:${slug}/demo/demo.grist`)
    const { title } = JSON.parse(git("show", `origin/widgets-dist:${slug}/demo/demo.json`).toString())
    return { bytes, title }
  } catch {
    console.error(`${slug}: no demo document in widgets-dist (a widget never released has none yet)`)
    process.exit(1)
  }
}

/** Vite, as the widget's own dependency resolves it. */
export async function viteFor(dir) {
  return import(createRequire(join(dir, "package.json")).resolve("vite"))
}

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
}

/**
 * A static server on localhost: `routes` maps a URL prefix to a folder, or
 * to a function returning `{type, body}` (or null: not found). Nothing
 * outside those folders is served.
 */
export function serveStatic(port, routes) {
  const server = createServer((req, res) => {
    let path
    try {
      path = decodeURIComponent(new URL(req.url, "http://localhost").pathname)
    } catch {
      return res.writeHead(400).end()
    }
    for (const [prefix, target] of Object.entries(routes)) {
      if (!(path === prefix || path.startsWith(prefix.endsWith("/") ? prefix : prefix + "/"))) continue
      if (typeof target === "function") {
        const found = target(path)
        if (!found) break
        const { type, body } = found
        res.writeHead(200, { "content-type": type, "cache-control": "no-store" })
        return res.end(body)
      }
      const file = normalize(join(target, path.slice(prefix.length) || "index.html"))
      if (!(file + sep).startsWith(target + sep) && file !== target) break
      const found = existsSync(file) && statSync(file).isDirectory() ? join(file, "index.html") : file
      if (!existsSync(found)) break
      res.writeHead(200, { "content-type": TYPES[extname(found)] ?? "application/octet-stream", "cache-control": "no-store" })
      return createReadStream(found).pipe(res)
    }
    res.writeHead(404).end()
  })
  return new Promise((ok, ko) => server.once("error", ko).listen(port, "127.0.0.1", () => ok(server)))
}

const RELOAD_SCRIPT = `/* pnpm preview: reload when build.json names a newer build. */
(function () {
  var current = document.currentScript.dataset.build;
  setInterval(async function () {
    try {
      var res = await fetch("build.json?ts=" + Date.now(), { cache: "no-store" });
      var data = res.ok ? await res.json() : null;
      if (data && data.build && data.build !== current) {
        var url = new URL(location.href);
        url.searchParams.set("__preview", data.build); // a new URL: no cached page
        location.replace(url.toString()); // keeps Grist's own query parameters
      }
    } catch (e) { /* mid-upload or offline: try again */ }
  }, 1000);
})();
`

/**
 * The widget `slug`'s preview, as static files in `out` (`.preview/<slug>/`): its
 * demo page (grist-static from `gristStatic`), its last release's demo
 * document, and the widget built from its source into `widget/`, with
 * `widget/build.json` naming the build. With `watch`, it rebuilds on each
 * save (a failed build changes nothing) and, with `reload` (the default
 * when watching), the widget reloads itself when build.json changes.
 * Without `demo`, the widget alone, which may never have been released: for a
 * target with a document of its own. `vite` adds to Vite's build options.
 * `onBuild({ out, build, title })` runs after each build. Resolves with
 * `{ out, title }` once the first build is done.
 */
export async function previewSite(
  slug,
  { out = join(ROOT, ".preview", slug), gristStatic = GRIST_STATIC_BASE, watch = false, reload = watch, demo = true, vite = {}, onBuild = () => {} } = {},
) {
  const dir = widgetDir(slug)
  rmSync(out, { recursive: true, force: true })
  mkdirSync(out, { recursive: true })
  const { bytes, title } = demo ? demoDocument(slug) : { title: slug }
  if (demo) {
    writeFileSync(join(out, "demo.grist"), bytes)
    writeFileSync(join(out, "index.html"), demoPageHtml({ title, widget: "widget/", gristStatic }))
  }

  const stamp = async () => {
    const build = Date.now().toString(36)
    const widget = join(out, "widget")
    writeFileSync(join(widget, "build.json"), JSON.stringify({ build }))
    if (reload) {
      const index = join(widget, "index.html")
      const tag = `<script src="./preview-reload.js" data-build="${build}"></script>`
      writeFileSync(index, readFileSync(index, "utf8").replace("</body>", `${tag}\n</body>`))
      writeFileSync(join(widget, "preview-reload.js"), RELOAD_SCRIPT)
    }
    await onBuild({ out, build, title })
  }

  const { build } = await viteFor(dir)
  const options = { root: dir, configFile: join(dir, "vite.config.ts"), logLevel: "warn" }
  if (!watch) {
    await build({ ...options, build: { ...vite, outDir: join(out, "widget"), emptyOutDir: true } })
    await stamp()
    return { out, title }
  }
  // A failed build (Vite logs it) still ends with END: stamp only after a
  // BUNDLE_END, so the widget stays on its last good build.
  const watcher = await build({ ...options, build: { ...vite, outDir: join(out, "widget"), emptyOutDir: true, watch: {} } })
  return new Promise((ready) => {
    let built = false
    let first = true
    watcher.on("event", async (event) => {
      if (event.code === "START") built = false
      else if (event.code === "BUNDLE_END") built = true
      else if (event.code === "END" && built) {
        await stamp()
        if (first) (first = false), ready({ out, title })
      }
    })
  })
}

/** Resolves once the widget has drawn inside Grist on `page` (Playwright): text other than "Connecting to Grist". */
export async function widgetDrawn(page, timeout = 60_000) {
  const until = Date.now() + timeout
  for (;;) {
    for (const frame of page.frames()) {
      if (frame === page.mainFrame()) continue
      const text = await frame.evaluate(() => document.body?.innerText ?? "").catch(() => "")
      if (text.trim() !== "" && !text.includes("Connecting to Grist")) return
    }
    if (Date.now() > until) throw new Error(`${page.url()}: the widget didn't draw within ${timeout / 1000} s`)
    await page.waitForTimeout(250)
  }
}
