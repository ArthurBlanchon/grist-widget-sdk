// What `pnpm preview:local` and `pnpm preview:live` share: a catalog
// widget's folder, its demo document, and the demo page that opens it in
// grist-static (the same page the site serves at /widgets/<slug>/demo/).

import { execFileSync } from "node:child_process"
import { createReadStream, existsSync, statSync } from "node:fs"
import { createServer } from "node:http"
import { createRequire } from "node:module"
import { extname, join, normalize, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"

import { demoPageHtml } from "../../packages/create-grist-widget/src/demo-page.mjs"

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

/** The demo page: grist-static from `gristStatic`, the widget from `widget` (both URLs, relative or absolute). */
export function demoPage({ title, widget, gristStatic }) {
  return demoPageHtml({ title, widget, gristStatic })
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
