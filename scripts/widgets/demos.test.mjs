import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import { createHash } from "node:crypto"

import { DEMO_TITLE_PLACEHOLDER, DEMO_URL_PLACEHOLDER, demoPageHtml, GRIST_STATIC_VERSION, patchDemoDocument, patchDemoTitle } from "../../packages/create-grist-widget/src/demo-page.mjs"
import { demoHash, demosToMake, releasedSlugs } from "./demos.mjs"

const kanban = { slug: "kanban-board", title: "Kanban board", options: { requiredAccess: "full", columns: [{ name: "Title" }] } }

test("only release.mjs's `slug@x.y.z` lines name the widgets released", () => {
  const output = [
    "\u001b[36mvite v8.4.0 \u001b[32mbuilding client environment for production...\u001b[39m",
    "transforming...",
    "../../_temp/widgets-dist/map/1.2.0/index.html  0.79 kB",
    "",
    "✓ built in 523ms",
    "map@1.2.0",
    "kanban-board@0.3.1",
    "map@1.2.0",
    "not a slug@1.2",
    "map@1.3.0-beta.1",
    "-map@1.3.0",
    "map@1.3.0@x",
  ].join("\n")
  assert.deepEqual(releasedSlugs(output), ["map", "kanban-board"])
  assert.deepEqual(releasedSlugs(""), [])
})

test("a demo is made when missing, or when the title, access or columns changed", () => {
  const dist = mkdtempSync(join(tmpdir(), "demos-"))
  assert.deepEqual(demosToMake([kanban], dist).map((w) => w.slug), ["kanban-board"])
  mkdirSync(join(dist, "kanban-board", "demo"), { recursive: true })
  writeFileSync(join(dist, "kanban-board", "demo", "demo.grist"), "")
  writeFileSync(join(dist, "kanban-board", "demo", "demo.json"), JSON.stringify({ hash: demoHash(kanban) }))
  assert.deepEqual(demosToMake([kanban], dist), [])
  const changed = { ...kanban, options: { ...kanban.options, columns: [{ name: "Title" }, { name: "Status" }] } }
  assert.deepEqual(demosToMake([changed], dist).map((w) => w.slug), ["kanban-board"])
})

test("the demo page's contract with the stored demo documents is unchanged", () => {
  // A demo document is made again only at its widget's release, and the
  // site serves the stored ones with the current demo page. A change to
  // the placeholders or to how the page patches a document breaks the demo
  // page of every widget not released since: it ships with every widget
  // released (docs/operations/site-deploy.md), and this pin changes with it.
  // build-site.mjs also reads demo.json's `title` and the file name
  // demo.grist from widgets-dist: changing either needs the same.
  // The page itself (how it fetches and patches the document) and the
  // grist-static version that opens it are part of it.
  const contract = {
    url: DEMO_URL_PLACEHOLDER,
    title: DEMO_TITLE_PLACEHOLDER,
    patch: patchDemoDocument.toString(),
    patchTitle: patchDemoTitle.toString(),
    page: demoPageHtml({ title: "Map", widget: "../v1/", gristStatic: "https://example.invalid/grist-static/" }),
    gristStatic: GRIST_STATIC_VERSION,
  }
  assert.equal(
    createHash("sha256").update(JSON.stringify(contract)).digest("hex").slice(0, 16),
    "6a24b4c8c140ba56",
    "the demo page's contract changed (the placeholders, the source of patchDemoDocument or patchDemoTitle, the page demoPageHtml writes, or GRIST_STATIC_VERSION): if the stored demo documents no longer open as before (check one from widgets-dist), release every catalog widget with this change, or the served demo pages break; otherwise only this pin changes, with the maintainer's go",
  )
})
