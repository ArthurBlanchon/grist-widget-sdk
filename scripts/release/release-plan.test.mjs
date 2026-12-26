import assert from "node:assert/strict"
import { test } from "node:test"

import { isNotFound, lastChanged, pendingChangesets, releasePlan, verdict } from "./release-plan.mjs"

const pkg = (name, version, onNpm, parentVersion = "0.0.0") => ({ name, version, onNpm, parentVersion })

test("the README and config are not changesets", () => {
  assert.deepEqual(pendingChangesets(["README.md", "config.json", "alert-contrast.md", "readme.md"]), ["alert-contrast.md"])
})

test("the release pull request's merge: publish what npm doesn't have", () => {
  const plan = releasePlan({ changesets: [], packages: [pkg("grist-widget-sdk", "0.8.0", false), pkg("create-grist-widget", "0.8.0", false)] })
  assert.deepEqual(plan, { publish: true, unpublished: ["grist-widget-sdk@0.8.0", "create-grist-widget@0.8.0"] })
})

test("a dry dispatch: every version on npm, nothing to publish", () => {
  const plan = releasePlan({ changesets: [], packages: [pkg("grist-widget-sdk", "0.7.0", true), pkg("create-grist-widget", "0.7.0", true)] })
  assert.deepEqual(plan, { publish: false, unpublished: [] })
})

test("changesets pending: never publish from a checkout that has changesets", () => {
  const plan = releasePlan({ changesets: ["late.md"], packages: [pkg("grist-widget-sdk", "0.8.0", false), pkg("create-grist-widget", "0.8.0", false)] })
  assert.deepEqual(plan, { publish: false, unpublished: ["grist-widget-sdk@0.8.0", "create-grist-widget@0.8.0"] })
})

test("npm needs the last version that changed the SDK or the CLI, not one that only follows the common number", () => {
  const unchanged = "No changes in this release.\n\n"
  const sdk = `# grist-widget-sdk\n\n## 0.18.1\n\n${unchanged}## 0.18.0\n\n### Minor Changes\n\n- abc1234: A cell.\n\n  ### A title in a note\n\n## 0.13.4\n\n### Patch Changes\n\n- x\n`
  const cli = (version, text) => `# create-grist-widget\n\n## ${version}\n\n${text}`
  // The widgets alone changed in 0.18.1.
  assert.equal(lastChanged([sdk, cli("0.18.1", unchanged)]), "0.18.0")
  // The CLI changed: both go, the SDK with nothing new.
  assert.equal(lastChanged([sdk, cli("0.18.1", "### Patch Changes\n\n- x\n")]), "0.18.1")
  assert.equal(lastChanged([sdk.replaceAll("0.18", "0.9"), cli("0.10.0", "### Patch Changes\n\n- x\n")]), "0.10.0")
  assert.equal(lastChanged([cli("0.18.1", unchanged)]), null)
})

test("a private package never asks for a publish", () => {
  const plan = releasePlan({ changesets: [], packages: [{ name: "x", version: "1.0.0", private: true, onNpm: false }, pkg("grist-widget-sdk", "0.7.0", true)] })
  assert.deepEqual(plan, { publish: false, unpublished: [] })
})

test("only npm's 404 means unpublished; any other error fails the plan", () => {
  assert.equal(isNotFound("npm error code E404\nnpm error 404 No match found for version 9.9.9"), true)
  assert.equal(isNotFound("npm error 404 Not Found - GET https://registry.npmjs.org/x - Not found"), true)
  assert.equal(isNotFound("npm error code ETIMEDOUT"), false)
  assert.equal(isNotFound("npm error code E503 Service Unavailable"), false)
})

test("only the commit that raised the version publishes: a later commit, another tree, doesn't", () => {
  const later = releasePlan({ changesets: [], packages: [pkg("grist-widget-sdk", "0.8.0", false, "0.8.0"), pkg("create-grist-widget", "0.8.0", false, "0.8.0")] })
  assert.deepEqual(later, { publish: false, unpublished: ["grist-widget-sdk@0.8.0", "create-grist-widget@0.8.0"] })
  const merge = releasePlan({ changesets: [], packages: [pkg("grist-widget-sdk", "0.8.0", false, "0.7.0"), pkg("create-grist-widget", "0.8.0", false, "0.7.0")] })
  assert.equal(merge.publish, true)
  // One package raised here, the other left behind from an earlier commit: not from this tree either.
  const mixed = releasePlan({ changesets: [], packages: [pkg("grist-widget-sdk", "0.8.0", false, "0.7.0"), pkg("create-grist-widget", "0.8.0", false, "0.8.0")] })
  assert.equal(mixed.publish, false)
})

test("the launch: publish, or nothing at all, ends green; a version this commit can't publish fails it", () => {
  const raised = [pkg("grist-widget-sdk", "0.8.0", false, "0.7.0"), pkg("create-grist-widget", "0.8.0", false, "0.7.0")]
  assert.equal(verdict(releasePlan({ changesets: [], packages: raised }), []).ok, true)
  const live = [pkg("grist-widget-sdk", "0.7.0", true), pkg("create-grist-widget", "0.7.0", true)]
  assert.equal(verdict(releasePlan({ changesets: [], packages: live }), []).ok, true)
  const later = [pkg("grist-widget-sdk", "0.8.0", false, "0.8.0"), pkg("create-grist-widget", "0.8.0", false, "0.8.0")]
  const wrong = verdict(releasePlan({ changesets: [], packages: later }), [])
  assert.equal(wrong.ok, false)
  assert.match(wrong.message, /isn't the one that raised the version/)
  const pending = verdict(releasePlan({ changesets: ["a.md"], packages: raised }), ["a.md"])
  assert.equal(pending.ok, false)
  assert.match(pending.message, /changesets are pending/)
})
