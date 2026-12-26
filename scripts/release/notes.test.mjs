import assert from "node:assert/strict"
import { test } from "node:test"

import { cap, changelogSection, dated, versionPrBody } from "./notes.mjs"

const CHANGELOG = `# grist-widget-sdk

## 0.9.1

### Patch Changes

- abc1234: A fix.

## 0.9.0

No changes in this release.
`

test("a version's section, without its heading or the next version", () => {
  assert.equal(changelogSection(CHANGELOG, "0.9.1"), "### Patch Changes\n\n- abc1234: A fix.")
  assert.equal(changelogSection(CHANGELOG, "0.9.0"), "No changes in this release.")
  assert.equal(changelogSection(CHANGELOG, "0.8.0"), null)
  assert.equal(changelogSection("## 0.9.1 (2026-12-27)\n\n- A fix.\n", "0.9.1"), "- A fix.")
  // 0.9.1 is not 0.9.10.
  assert.equal(changelogSection("## 0.9.10\n\nx\n", "0.9.1"), null)
})

test("a widget's new entry gets the day of the release, once", () => {
  const text = "# Changelog\n\nNewest first.\n\n## 0.18.0\n\n- x\n\n## 0.5.2\n\n- y\n"
  assert.equal(dated(text, "2026-12-27"), text.replace("## 0.18.0", "## 0.18.0 (2026-12-27)"))
  assert.equal(dated(dated(text, "2026-12-27"), "2026-12-28"), dated(text, "2026-12-27"))
})

test("the release pull request body: what changed in the version, and whether npm gets it", () => {
  const pkg = (dir, name, changelog) => ({ dir, name, version: "0.9.1", changelog })
  const map = pkg("widgets/map", "@grist-widgets/map", "# Changelog\n\n## 0.9.1 (2026-12-27)\n\n### Patch Changes\n\n- def5678: Countries.\n")
  const same = "## 0.9.1\n\nNo changes in this release.\n"
  const all = versionPrBody([pkg("apps/www", "www", same), pkg("packages/core", "grist-widget-sdk", CHANGELOG), pkg("packages/create-grist-widget", "create-grist-widget", same), map])
  assert.match(all, /^npm: the SDK and the CLI, together\.$/m)
  assert.match(all, /## grist-widget-sdk\n\n### Patch Changes\n\n- abc1234: A fix\.\n\n## @grist-widgets\/map\n\n### Patch Changes\n\n- def5678: Countries\./)
  assert.match(all, /^Unchanged: www, create-grist-widget\.$/m)
  const widget = versionPrBody([pkg("apps/www", "www", same), pkg("packages/core", "grist-widget-sdk", same), pkg("packages/create-grist-widget", "create-grist-widget", same), map])
  assert.match(widget, /^npm: nothing\./m)
  assert.doesNotMatch(widget, /release\.yml/)
})

test("a body over GitHub's limit is cut, and says so", () => {
  assert.equal(cap("short", 10), "short")
  const cut = cap("x".repeat(20), 10)
  assert.ok(cut.startsWith("x".repeat(10)))
  assert.match(cut, /cut here/)
})
