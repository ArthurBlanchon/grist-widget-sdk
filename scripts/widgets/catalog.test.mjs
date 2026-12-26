import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import { catalogEntry, columnRows, gristWidgetId, gristWidgetList, readCatalog, readWidgets, recentChanges, section, writeSiteCatalog } from "./catalog.mjs"
import { listWidgets } from "./check-widgets.mjs"

const SPEC = (status) => `---
slug: board
title: Board
category: visualisation
status: ${status}
access: full
---

# Board

## Job

Rows as cards, with \`Status\` as the column.

## Columns

| Column | Type | Required | Use |
| --- | --- | --- | --- |
| Title | Text | yes | the card's title |
| Status | Choice, Text | yes | the card's column |
| Value | Numeric or Int, several columns | no | summed, a series each |

The columns work together: Status picks the card's column.

| Grist type | Shown as |
| --- | --- |
| Text | a line |

## Access

\`full\`: moving a card writes its Status.

## Acceptance criteria

- **AC-1** x
`

function widgetsDir(widgets) {
  const dir = mkdtempSync(join(tmpdir(), "catalog-"))
  for (const [slug, { status, version = "1.2.0" }] of Object.entries(widgets)) {
    mkdirSync(join(dir, slug))
    writeFileSync(join(dir, slug, "SPEC.md"), SPEC(status).replace("slug: board", `slug: ${slug}`).replace("title: Board", `title: ${slug}`))
    writeFileSync(join(dir, slug, "package.json"), JSON.stringify({ name: `@grist-widgets/${slug}`, version, description: `${slug}, briefly.`, license: "MIT" }))
    writeFileSync(join(dir, slug, "CHANGELOG.md"), `# Changelog\n\n## ${version} (2026-11-15)\n\n- A fix.\n\n## 1.0.0\n\nFirst release.\n`)
  }
  return dir
}

test("a spec's sections and Columns table: its first table, the rest as prose", () => {
  const body = SPEC("beta").split("---\n")[2]
  assert.equal(section(body, "Job"), "Rows as cards, with `Status` as the column.")
  assert.equal(section(body, "Network"), "")
  assert.deepEqual(columnRows(body), [
    { name: "Title", types: ["Text"], required: true, multiple: false, use: "the card's title" },
    { name: "Status", types: ["Choice", "Text"], required: true, multiple: false, use: "the card's column" },
    { name: "Value", types: ["Numeric", "Int"], required: false, multiple: true, use: "summed, a series each" },
  ])
  const dir = widgetsDir({ board: { status: "beta" } })
  const note = catalogEntry("board", join(dir, "board")).columnsNote
  assert.match(note, /^The columns work together/)
  assert.match(note, /\| Grist type \| Shown as \|/)
})

test("the newest changelog entries, with their dates when headings have them", () => {
  assert.deepEqual(recentChanges("## 1.1.0 (2026-11-15)\n\n- A fix.\n\n## 1.0.0\n\nFirst.\n"), [
    { version: "1.1.0", date: "2026-11-15", text: "- A fix." },
    { version: "1.0.0", date: null, text: "First." },
  ])
  assert.equal(recentChanges("## 1.1.0\n\na\n\n## 1.0.0\n\nb\n", 1).length, 1)
  // A version that only follows the common number says nothing of the widget.
  assert.deepEqual(recentChanges("## 1.1.0 (2026-12-27)\n\nNo changes in this release.\n\n## 1.0.0\n\nb\n", 1).map((c) => c.version), ["1.0.0"])
})

test("an entry installs from its major's channel on gristwidgets.com, with the github.io copy beside it", () => {
  const dir = widgetsDir({ board: { status: "beta", version: "2.3.1" } })
  const entry = catalogEntry("board", join(dir, "board"))
  assert.equal(entry.channel, "v2")
  assert.equal(entry.installUrl, "https://gristwidgets.com/widgets/board/v2/")
  assert.equal(entry.alternateUrl, "https://arthurblanchon.github.io/grist-widget-sdk/widgets/board/v2/")
  assert.equal(entry.accessNote, "`full`: moving a card writes its Status.")
  assert.equal(entry.changes[0].version, "2.3.1")
})

test("drafts and retired widgets are left out, the rest sorted by title", () => {
  const dir = widgetsDir({ zeta: { status: "stable" }, alpha: { status: "beta" }, wip: { status: "draft" }, old: { status: "retired" } })
  assert.deepEqual(readCatalog(dir).map((w) => w.slug), ["alpha", "zeta"])
})

test("Grist's list points at the origin serving it", () => {
  const dir = widgetsDir({ board: { status: "beta" } })
  const [entry] = gristWidgetList(readCatalog(dir), "https://arthurblanchon.github.io/grist-widget-sdk/")
  assert.equal(entry.url, "https://arthurblanchon.github.io/grist-widget-sdk/widgets/board/v1/")
  assert.equal(entry.accessLevel, "full")
  assert.equal(entry.published, true)
  assert.equal(entry.widgetId, "@grist-widgets/board/v1")
  assert.equal(entry.lastUpdatedAt, "2026-11-15T00:00:00.000Z")
  assert.equal(entry.gristWidgetSdk.channel, "v1")
  // As grist.ready() takes them: Grist holds whoever adds the widget to them.
  assert.deepEqual(entry.columns, [
    { name: "Title", type: "Text", optional: false, allowMultiple: false, description: "the card's title" },
    { name: "Status", type: "Choice,Text", optional: false, allowMultiple: false, description: "the card's column" },
    { name: "Value", type: "Numeric,Int", optional: true, allowMultiple: true, description: "summed, a series each" },
  ])
  // The spec may be ahead of the release its URL serves: the release's own win.
  const released = [{ name: "Title", type: "Text", optional: false, allowMultiple: false, description: "" }]
  const [served] = gristWidgetList(readCatalog(dir), "https://gristwidgets.com", { board: { v1: "1.2.0" } }, { board: released })
  assert.deepEqual(served.columns, released)

  const out = mkdtempSync(join(tmpdir(), "site-"))
  writeSiteCatalog(out, "https://gristwidgets.com", { widgets: readWidgets(dir) })
  assert.equal(JSON.parse(readFileSync(join(out, "grist-widgets.json"), "utf8"))[0].url, "https://gristwidgets.com/widgets/board/v1/")
  assert.equal(JSON.parse(readFileSync(join(out, "catalog.json"), "utf8"))[0].slug, "board")
})

// Grist looks a gallery widget's URL up by its widgetId each time a document
// loads it: an id that moved to a new major would carry the document onto it.
test("a new major leaves the documents on the previous one where they are", () => {
  const dir = widgetsDir({ board: { status: "stable", version: "1.0.0" } })
  const before = gristWidgetList(readWidgets(dir), "https://gristwidgets.com", { board: { v0: "0.9.0" } })
  const after = gristWidgetList(readWidgets(dir), "https://gristwidgets.com", { board: { v0: "0.9.0", v1: "1.0.0" } })
  const v0 = gristWidgetId("board", "v0")
  assert.equal(before.find((w) => w.widgetId === v0).url, "https://gristwidgets.com/widgets/board/v0/")
  assert.equal(after.find((w) => w.widgetId === v0).url, "https://gristwidgets.com/widgets/board/v0/")
  // Still found by its id, but no longer offered in the gallery, named by its
  // major in the creator panel, and without the new major's columns.
  const old = after.find((w) => w.widgetId === v0)
  assert.equal(old.published, false)
  assert.equal(old.name, "board (v0)")
  assert.equal(old.gristWidgetSdk.version, "0.9.0")
  assert.equal(old.columns, undefined)
  assert.deepEqual(after.filter((w) => w.published).map((w) => w.widgetId), ["@grist-widgets/board/v1"])
})

test("a retired widget's majors stay in Grist's list, unpublished; a draft never released isn't in it", () => {
  const dir = widgetsDir({ old: { status: "retired" }, wip: { status: "draft" } })
  const list = gristWidgetList(readWidgets(dir), "https://gristwidgets.com", { old: { v0: "0.3.0", v1: "1.2.0" } })
  assert.deepEqual(list.map((w) => [w.widgetId, w.published]), [
    ["@grist-widgets/old/v0", false],
    ["@grist-widgets/old/v1", false],
  ])
})

test("a released widget whose folder is gone fails the list, rather than orphan its documents", () => {
  const dir = widgetsDir({ board: { status: "beta" } })
  assert.throws(() => gristWidgetList(readWidgets(dir), "https://gristwidgets.com", { gone: { v0: "0.1.0" } }), /gone/)
})

test("a folder without a spec isn't a widget", () => {
  const dir = widgetsDir({ board: { status: "beta" } })
  mkdirSync(join(dir, "leftover", "node_modules"), { recursive: true })
  assert.deepEqual(readWidgets(dir).map((w) => w.slug), ["board"])
})

test("every listed catalog widget has a job, columns, an access note and, once released, a changelog", () => {
  const catalog = readCatalog()
  assert.ok(catalog.length > 0 && catalog.length <= listWidgets().length)
  for (const w of catalog) {
    assert.ok(w.job, `${w.slug}: no Job`)
    assert.ok(w.columns.length || w.columnsNote, `${w.slug}: no Columns`)
    assert.ok(w.accessNote, `${w.slug}: no Access`)
    assert.ok(w.changes.length || w.version === "0.0.0", `${w.slug}: changelog`)
  }
})
