import assert from "node:assert/strict"
import { test } from "node:test"

import { cap, changelogSection, versionPrBody } from "./notes.mjs"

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
  // 0.9.1 is not 0.9.10.
  assert.equal(changelogSection("## 0.9.10\n\nx\n", "0.9.1"), null)
})

test("the release pull request body names each package's version and its entries", () => {
  const body = versionPrBody([
    { name: "grist-widget-sdk", version: "0.9.1", changelog: CHANGELOG },
    { name: "create-grist-widget", version: "0.9.1", changelog: "# create-grist-widget\n" },
  ])
  assert.match(body, /## grist-widget-sdk@0\.9\.1\n\n### Patch Changes\n\n- abc1234: A fix\./)
  assert.match(body, /## create-grist-widget@0\.9\.1\n\nNo entry\./)
})

test("a body over GitHub's limit is cut, and says so", () => {
  assert.equal(cap("short", 10), "short")
  const cut = cap("x".repeat(20), 10)
  assert.ok(cut.startsWith("x".repeat(10)))
  assert.match(cut, /cut here/)
})
