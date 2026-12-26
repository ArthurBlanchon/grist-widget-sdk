/**
 * saved.json, for a widget a document can hold: the widget's built page in one
 * piece, to write in the document instead of its address. Written next to
 * index.html when the widget's SPEC.md says how it is saved:
 *
 *   saved: on a click    a person asks for it
 *   saved: by itself     also when a person gives the widget full access
 *
 * The page holds the very files the build ships (the plugin API, the CSS, the
 * JavaScript) and their licence notices, compressed. Its fonts stay out: the
 * text takes Grist's, or the browser's.
 */
import { createHash } from "node:crypto"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { gzipSync } from "node:zlib"

import { parseCspExtra, savedCsp, specCsp, specValue, widgetCsp } from "./csp.mjs"
import { PLUGIN_API_FILE } from "./plugin-api.mjs"

const SAVED = ["on a click", "by itself"]

const specText = (widgetDir) => {
  const spec = path.join(widgetDir, "SPEC.md")
  return existsSync(spec) ? readFileSync(spec, "utf8") : ""
}

/** A widget's `saved:`, or "" for one that stays at its address. */
export function savedWhen(widgetDir) {
  const value = specValue(specText(widgetDir), "saved")
  if (value && !SAVED.includes(value)) throw new Error(`${widgetDir}/SPEC.md: saved: ${value} is neither ${SAVED.map((v) => `"${v}"`).join(" nor ")}`)
  return value
}

/** A widget's `access:`, or "" when its SPEC.md doesn't say. */
export const specAccess = (widgetDir) => specValue(specText(widgetDir), "access")

const sha256 = (text, encoding) => createHash("sha256").update(text).digest(encoding)

/**
 * The page's one script: decompresses the build, then starts what it holds, in
 * the order index.html does. The build is written in it, so that the hash that
 * allows the script covers all it runs: read from the page, it could be another.
 */
const start = (build) => `
const data = Uint8Array.from(atob("${build}"), (c) => c.charCodeAt(0))
const run = (code, type) => new Promise((resolve, reject) => {
  const src = URL.createObjectURL(new Blob([code], { type: "text/javascript" }))
  document.head.append(Object.assign(document.createElement("script"), { type, src, onload: resolve, onerror: reject }))
})
new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("gzip"))).json().then(async ([api, css, js]) => {
  document.head.append(Object.assign(document.createElement("style"), { textContent: css }))
  await run(api, "text/javascript")
  await run(js, "module")
})
`

/**
 * What only the save knows, for it to fill in (grist-widget-sdk's
 * packages/core/src/app/saved.ts): the widget's site, which the page asks for
 * a newer version; and its address, then the time. Outside the script's text,
 * which its hash fixes.
 */
const SITE = "https://site.invalid"
const SAVED_FROM = 'data-saved=""'

/** What every build writes beside its one script and its one style sheet. */
const KNOWN = ["index.html", PLUGIN_API_FILE, "licenses.json", "THIRD-PARTY-NOTICES.txt"]

/**
 * The built page in one piece. `files` is what the build wrote, by name. A file
 * the page would have to fetch (a second script, an image) fails the build:
 * saved, there is nowhere to fetch it from.
 */
export function savedPage(files, extra = {}) {
  const names = Object.keys(files).filter((f) => !KNOWN.includes(f) && !/\.(?:woff2?|ttf|otf|map)$/.test(f))
  const js = names.filter((f) => f.endsWith(".js"))
  const css = names.filter((f) => f.endsWith(".css"))
  const beside = [...js.slice(1), ...css.slice(1), ...names.filter((f) => !/\.(?:js|css)$/.test(f))]
  if (beside.length) throw new Error(`saved: the widget's page can't fetch a file once it is in a document, and the build has ${beside.join(", ")}`)
  const parts = [files[PLUGIN_API_FILE], (files[css[0]] ?? "").replace(/@font-face\s*\{[^}]*\}/g, ""), files[js[0]], files["THIRD-PARTY-NOTICES.txt"]]
  const script = start(gzipSync(JSON.stringify(parts), { level: 9 }).toString("base64"))
  // A frame shows no icon, and the browser asks for it all the same.
  let page = files["index.html"].replace(/<link [^>]*rel="[^"]*icon"[^>]*>/g, "")
  const swap = (tag, by) => {
    if (!page.includes(tag)) throw new Error(`saved: the built index.html has no ${tag}`)
    page = page.replace(tag, () => by)
  }
  swap(widgetCsp(extra), savedCsp(extra, `sha256-${sha256(script, "base64")}`, SITE))
  swap(`<script type="module" crossorigin src="./${js[0]}"></script>`, "")
  if (css.length) swap(`<link rel="stylesheet" crossorigin href="./${css[0]}">`, "")
  // The page starts where it loaded the plugin API, once its elements are there.
  swap(`<script src="./${PLUGIN_API_FILE}"></script>`, `<script ${SAVED_FROM}>${script}</script>`)
  return page
}

/** @param {string} widgetDir */
export function savedPlugin(widgetDir) {
  return {
    name: "grist-widgets:saved",
    apply: "build",
    // Once everything is written, so it holds the bytes the address serves.
    writeBundle(options, bundle) {
      if (!savedWhen(widgetDir)) return
      const files = Object.fromEntries(Object.values(bundle).map((f) => [f.fileName, String(f.type === "chunk" ? f.code : Buffer.from(f.source))]))
      const html = savedPage(files, parseCspExtra(specCsp(specText(widgetDir))).extra)
      const { version } = JSON.parse(readFileSync(path.join(widgetDir, "package.json"), "utf8"))
      writeFileSync(path.join(options.dir, "saved.json"), JSON.stringify({ version, sha256: sha256(html, "hex"), html }))
    },
  }
}
