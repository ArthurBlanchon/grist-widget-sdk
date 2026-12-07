import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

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
