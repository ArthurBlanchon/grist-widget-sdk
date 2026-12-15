// pnpm preview <widget> --target claude-artifact [--page] [--all]
//
// The preview in a claude.ai artifact, for a Claude session: one artifact,
// published once, shows any catalog widget. Its page (--page) holds only
// grist-static; each widget build reaches it through the artifact's
// database, and the open page reloads the widget's frame alone, without
// reloading Grist (a new demo document reloads the page). Everything
// claude.ai-specific lives in this file and claude-artifact.html; the
// workflow is the widget-preview skill (.claude/skills/widget-preview/).
//
// Why the detours: the artifact's viewer refuses to open its own HTML
// files in a frame (the widget is inlined, srcdoc), serves only some file
// types (.whl and .zip go up as .wasm), and refuses text with control
// characters (escaped); a page republish reloads every open view, while a
// database write reaches the open page at once.
//
//   --page  writes .preview/claude-artifact/page/ and the file maps to
//           publish it with (once per artifact).
//   (none)  builds the widget once and writes the database writes that
//           send it: .preview/claude-artifact/batches.json. Only what
//           changed since the last run is sent; --all sends everything
//           (a new session, or a batch that failed).
//   --prune <dir>  reads the artifact's database as listed into <dir>
//           (ArtifactData "list" of preview-builds and preview-chunks, with
//           out_dir) and writes the deletes of every document the newest
//           build doesn't use: what earlier sessions or failed batches left.
//
// It builds into .preview/claude-artifact/, never into the folder another
// target serves, with every dynamic import and asset inlined: the page can
// only show what the widget's index.html loads. What still loads a file at
// run time (a worker, a file in public/) is named, and won't work there.

import { createHash } from "node:crypto"
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { dirname, extname, join, relative } from "node:path"
import { parseArgs } from "node:util"

import { patchDemoDocument, patchDemoTitle } from "../../../packages/create-grist-widget/src/demo-page.mjs"
import { gristStaticPackage } from "../../site/grist-static.mjs"
import { previewSite, ROOT, serveStatic, widgetDrawn } from "../preview.mjs"

const HERE = join(ROOT, ".preview", "claude-artifact")
const CHUNK = 200_000 // characters per database document (each is capped at 256 KiB)
const BATCH = 900_000 // bytes per batch (capped at 1 MiB)
const INLINE = { rolldownOptions: { output: { codeSplitting: false } }, assetsInlineLimit: () => true }
const TEXT = new Set([".html", ".js", ".mjs", ".css", ".json", ".txt", ".svg", ".md"])

export async function run(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { page: { type: "boolean", default: false }, all: { type: "boolean", default: false }, prune: { type: "string" } },
  })
  if (values.prune) prune(values.prune)
  else if (values.page) await page(positionals[0])
  else await update(positionals[0], values.all)
}

// ---------------------------------------------------------------- the page

// The viewer serves these types only; and refuses a text file holding a
// control character or U+FFFD, which grist-static's bundles hold only
// inside string literals, where an escape means the same.
const escapeText = (text) => text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffd]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"))
const published = (rel) => (/\.(whl|zip)$/.test(rel) ? rel + ".wasm" : rel)
const WORKER_FETCH = `/* claude-artifact: .whl and .zip are published as .wasm */(function(){var f=self.fetch;self.fetch=function(u,o){var s=typeof u==="string"?u:(u&&u.url)||String(u);if(/\\.(whl|zip)(\\?|$)/.test(s))return f.call(self,s.replace(/\\.(whl|zip)(\\?|$)/,".$1.wasm$2"),o);return f.call(self,u,o)}})();\n`

async function page(slug) {
  const gs = `${await gristStaticPackage()}/dist`
  // The files a demo page loads, read from a real load of `slug`'s preview
  // (English and French), plus every locale and Python package, which
  // load on demand. Grist features the demo view never opens (charts, the
  // formula editor) aren't published: the preview is the widget's.
  const used = new Set()
  const { out } = await previewSite(slug, { out: join(HERE, "site"), gristStatic: "/gs/", vite: INLINE })
  const server = await serveStatic(4199, { "/gs/": gs, "/": out })
  const { chromium } = await import("playwright")
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
  try {
    for (const locale of ["en-US", "fr-FR"]) {
      const view = await browser.newPage({ locale })
      view.on("request", (r) => {
        const path = new URL(r.url()).pathname
        if (path.startsWith("/gs/")) used.add(path.slice(4))
      })
      await view.goto("http://127.0.0.1:4199/")
      await widgetDrawn(view)
      await view.waitForTimeout(2000)
      await view.close()
    }
  } finally {
    await browser.close()
    server.close()
  }
  const walk = (d) => readdirSync(join(gs, d)).flatMap((n) => (statSync(join(gs, d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]))
  for (const rel of [...walk("locales"), ...walk("pipe/packages")]) used.add(rel)

  const dest = join(HERE, "page")
  rmSync(dest, { recursive: true, force: true })
  const files = {}
  for (const rel of [...used].filter((r) => existsSync(join(gs, r))).sort()) {
    const to = join(dest, "gs", published(rel))
    mkdirSync(dirname(to), { recursive: true })
    if (TEXT.has(extname(rel))) {
      const text = escapeText(readFileSync(join(gs, rel), "utf8"))
      writeFileSync(to, (rel === "webworker.bundle.js" ? WORKER_FETCH : "") + text)
    } else copyFileSync(join(gs, rel), to)
    files[`gs/${published(rel)}`] = to
  }
  const template = readFileSync(new URL("./claude-artifact.html", import.meta.url), "utf8")
  writeFileSync(join(dest, "index.html"), template.replace("/* PATCH_FUNCTIONS */", `${patchDemoDocument}\n${patchDemoTitle}`))

  // A publish sends at most 255 files and 64 MB.
  const groups = [{}]
  let size = 0
  for (const [path, from] of Object.entries(files)) {
    const bytes = statSync(from).size
    if (Object.keys(groups.at(-1)).length >= 250 || size + bytes > 60e6) groups.push({}), (size = 0)
    groups.at(-1)[path] = from
    size += bytes
  }
  groups.forEach((group, i) => writeFileSync(join(HERE, `files-${i + 1}.json`), JSON.stringify(group, null, 1)))
  console.log(`The page: ${join(dest, "index.html")}, with ${Object.keys(files).length} grist-static files in ${groups.length} publish(es):`)
  groups.forEach((_, i) => console.log(`  ${join(HERE, `files-${i + 1}.json`)}  (the Artifact tool's \`files\`)`))
}

// -------------------------------------------------------------- an update

async function update(slug, all) {
  const { out, title, build } = await new Promise((done) =>
    previewSite(slug, { out: join(HERE, "build"), reload: false, vite: INLINE, onBuild: (b) => done(b) }),
  )
  // What this machine sent before: each file's chunks, and every document
  // written (each once, so at version 1), to delete what the new build
  // no longer uses: the database holds 100 MB.
  const statePath = join(HERE, "sent.json")
  const state = existsSync(statePath) ? JSON.parse(readFileSync(statePath, "utf8")) : { files: {}, docs: [] }
  const sent = all ? {} : state.files
  const docs = join(HERE, "docs")
  rmSync(docs, { recursive: true, force: true })
  mkdirSync(docs, { recursive: true })

  // Every file the page needs: the demo document, and the files the
  // widget's index.html loads (with its CSS's fonts and images), which the
  // page inlines. Anything else the widget would fetch at run time can't be
  // shown: it is named, and not sent.
  const list = (d) => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? list(join(d, n)) : [join(d, n)]))
  const built = list(join(out, "widget")).map((f) => relative(out, f).split("\\").join("/"))
  const refs = (text, pattern, from) =>
    [...text.matchAll(pattern)].map((m) => m[1]).filter((u) => !/^(data:|https?:|\/\/|#)/.test(u))
      .map((u) => new URL(u.split(/[?#]/)[0], `http://x/${from}`).pathname.slice(1))
  const rels = ["demo.grist", "widget/index.html"]
  for (const rel of refs(readFileSync(join(out, "widget", "index.html"), "utf8"), /(?:src|href)="([^"]+)"/g, "widget/index.html")) {
    if (!built.includes(rel) || rels.includes(rel)) continue
    rels.push(rel)
    if (rel.endsWith(".css")) for (const asset of refs(readFileSync(join(out, rel), "utf8"), /url\(\s*["']?([^"')]+)["']?\s*\)/g, rel)) if (built.includes(asset) && !rels.includes(asset)) rels.push(asset)
  }
  const unshown = built.filter((r) => !rels.includes(r) && !/(build\.json|NOTICES|LICENSE|ATTRIBUTION|licenses\.json)/i.test(r))
  if (unshown.length) console.warn(`Not loaded by index.html, so not in the artifact (the widget can't fetch them there; use the local target's screenshots for what needs them): ${unshown.join(", ")}`)
  const files = {}
  const writes = []
  let n = 0
  for (const rel of rels) {
    const bytes = readFileSync(join(out, rel))
    const sha = createHash("sha256").update(bytes).digest("hex")
    const text = TEXT.has(extname(rel))
    const type = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png" }[extname(rel)] ?? "application/octet-stream"
    if (sent[rel]?.sha === sha) {
      files[rel] = sent[rel].file
      continue
    }
    const data = text ? bytes.toString("utf8") : bytes.toString("base64")
    const chunks = []
    for (let at = 0, size = CHUNK; at < data.length; at += size, size = CHUNK) {
      let body = JSON.stringify({ data: data.slice(at, at + size) })
      while (Buffer.byteLength(body) > 240_000) body = JSON.stringify({ data: data.slice(at, at + (size = Math.floor(size / 2))) })
      const id = `${build}-${n++}`
      const path = join(docs, `${id}.json`)
      writeFileSync(path, body)
      writes.push({ op: "set", collection: "preview-chunks", doc_id: id, file_path: path })
      chunks.push(id)
    }
    files[rel] = { type, encoding: text ? "text" : "base64", chunks }
    sent[rel] = { sha, file: files[rel] }
  }
  for (const rel of Object.keys(sent)) if (!rels.includes(rel)) delete sent[rel] // its chunks are deleted below
  const head = join(docs, `${build}.json`)
  writeFileSync(head, JSON.stringify({ at: Date.now(), slug, title, files }))
  writes.push({ op: "set", collection: "preview-builds", doc_id: build, file_path: head })
  const used = new Set(Object.values(files).flatMap((f) => f.chunks.map((id) => `preview-chunks/${id}`)))
  used.add(`preview-builds/${build}`)
  // --all follows a failed batch: the saved list may name documents never
  // written, and one missing pinned delete voids its batch. --prune cleans.
  const stale = all ? [] : state.docs.filter((path) => !used.has(path))

  // Batches of at most 50 writes and 1 MiB; the build's own document last,
  // so the page never reads a build whose chunks aren't there yet.
  const batches = [[]]
  let size = 0
  for (const w of writes) {
    const bytes = statSync(w.file_path).size
    if (batches.at(-1).length >= 50 || size + bytes > BATCH) batches.push([]), (size = 0)
    batches.at(-1).push(w)
    size += bytes
  }
  // Then the documents no other build of this machine's uses, once the new
  // build is in.
  for (let i = 0; i < stale.length; i += 50) {
    batches.push(stale.slice(i, i + 50).map((path) => {
      const [collection, doc_id] = path.split("/")
      return { op: "delete", collection, doc_id, if_version: 1 }
    }))
  }
  writeFileSync(join(HERE, "batches.json"), JSON.stringify(batches, null, 1))
  writeFileSync(statePath, JSON.stringify({ files: sent, docs: [...used] }))
  console.log(`${slug}, build ${build}: ${writes.length} document(s) to write, ${stale.length} to delete, in ${batches.length} batch(es): ${join(HERE, "batches.json")}`)
  console.log("Send each batch in order (ArtifactData, action \"batch\", its `writes`); if one fails, run again with --all, send it, then --prune.")
}

// -------------------------------------------------------------- the prune

// Every document is written once, under an id of its build: at version 1.
function prune(dir) {
  const read = (collection) => {
    const d = join(dir, collection)
    return existsSync(d) ? readdirSync(d).filter((n) => n.endsWith(".json")).map((n) => ({ id: n.slice(0, -5), ...JSON.parse(readFileSync(join(d, n), "utf8")) })) : []
  }
  for (const c of ["preview-builds", "preview-chunks"])
    if (!existsSync(join(dir, c))) throw new Error(`${join(dir, c)}: no listing (ArtifactData "list" of ${c}, with out_dir ${dir})`)
  const builds = read("preview-builds")
  const chunks = read("preview-chunks")
  if (!builds.length && chunks.length) throw new Error(`${dir}: chunks but no build listed; list preview-builds again rather than delete them all`)
  const newest = builds.reduce((a, b) => (b.at > (a?.at ?? -1) ? b : a), null)
  const keep = new Set(newest ? Object.values(newest.files).flatMap((f) => f.chunks) : [])
  const stale = [
    ...builds.filter((b) => b !== newest).map((b) => ({ op: "delete", collection: "preview-builds", doc_id: b.id, if_version: 1 })),
    ...chunks.filter((c) => !keep.has(c.id)).map((c) => ({ op: "delete", collection: "preview-chunks", doc_id: c.id, if_version: 1 })),
  ]
  const batches = []
  for (let i = 0; i < stale.length; i += 50) batches.push(stale.slice(i, i + 50))
  writeFileSync(join(HERE, "batches.json"), JSON.stringify(batches, null, 1))
  console.log(`Keeping build ${newest?.id ?? "(none)"}: ${stale.length} document(s) to delete, in ${batches.length} batch(es): ${join(HERE, "batches.json")}`)
}
