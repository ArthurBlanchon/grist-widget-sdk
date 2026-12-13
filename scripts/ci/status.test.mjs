import assert from "node:assert/strict"
import { test } from "node:test"

import { auditLines, distVersions, raised, redRuns, releaseWaits, repoFrom } from "./status.mjs"

test("a release commit waits for the run that releases each thing it raised", () => {
  const before = { "apps/www": "0.0.11", "packages/core": "0.9.1", "widgets/map": "0.3.5", "widgets/gantt": "0.5.3" }
  const site = raised(before, { ...before, "apps/www": "0.0.12", "widgets/map": "0.4.0" })
  assert.deepEqual(site, { site: true, packages: [], widgets: ["map"] })
  assert.deepEqual(releaseWaits(site, []), ["the publication (publish.yml)"])
  // A failed or cancelled run releases nothing; a green one does.
  assert.equal(releaseWaits(site, [{ name: "Publish", conclusion: "failure" }]).length, 1)
  assert.deepEqual(releaseWaits(site, [{ name: "Publish", conclusion: "success" }]), [])
  // A widget raised without the site waits for a publication that raises it.
  const widget = raised(before, { ...before, "widgets/gantt": "0.6.0" })
  assert.match(releaseWaits(widget, [{ name: "Publish", conclusion: "success" }])[0], /raising the site's version, for gantt/)
  const npm = raised(before, { ...before, "packages/core": "0.9.2" })
  assert.deepEqual(releaseWaits(npm, [{ name: "Publish", conclusion: "success" }]), ["the npm release (release.yml) of packages/core"])
  assert.deepEqual(releaseWaits(npm, [{ name: "release", conclusion: "success" }]), [])
})

test("main's red runs: the latest of each workflow only, and not one still running", () => {
  const runs = [
    { name: "ci", status: "completed", conclusion: "success" },
    { name: "Real Grist", status: "completed", conclusion: "failure" },
    { name: "ci", status: "completed", conclusion: "failure" },
    { name: "Publish", status: "in_progress", conclusion: null },
    { name: "release", status: "completed", conclusion: "cancelled" },
  ]
  assert.deepEqual(redRuns(runs).map((r) => r.name), ["Real Grist", "release"])
})

test("widgets-dist's versions, the repository and the audit, as GitHub, git and pnpm give them", () => {
  const tree = [
    { path: "map", type: "tree" },
    { path: "map/0.3.5", type: "tree" },
    { path: "map/v0", type: "tree" },
    { path: "map/0.3.5/index.html", type: "blob" },
    { path: "gantt/0.5.3", type: "tree" },
  ]
  assert.deepEqual(distVersions(tree), { map: ["0.3.5"], gantt: ["0.5.3"] })
  assert.equal(repoFrom("https://github.com/o/r.git"), "o/r")
  assert.equal(repoFrom("git@github.com:o/r"), "o/r")
  assert.equal(repoFrom("http://local_proxy@127.0.0.1:1234/git/o/r"), "o/r")
  assert.equal(repoFrom("", { GITHUB_REPOSITORY: "a/b" }), "a/b")
  const audit = { advisories: { 1: { severity: "low", module_name: "a", vulnerable_versions: "<1", title: "t", patched_versions: ">=1" }, 2: { severity: "critical", module_name: "b", vulnerable_versions: "*", title: "u", patched_versions: "" } } }
  assert.deepEqual(auditLines(audit).map((l) => l.split(":")[0]), ["critical", "low"])
  assert.match(auditLines(audit)[0], /patched none/)
  assert.deepEqual(auditLines({ advisories: {} }), [])
})
