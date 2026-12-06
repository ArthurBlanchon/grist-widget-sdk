// .github/CODEOWNERS and the `guardrails` workflow (ADR 0028, decision 3).
// The workflow runs on `pull_request` and `pull_request_review`, as the pull
// request's merge commit has it, and its checker as main's tip has it.
// CODEOWNERS gives `.github/` and `scripts/` to the maintainer, and main's
// ruleset requires the code owner's review, so a pull request that changes
// them needs their approval whatever the check says. This holds that:
//   - every file the workflow runs or reads is owned;
//   - nothing owned is delivery, so CODEOWNERS asks no review the check
//     wouldn't;
//   - no workflow runs on `pull_request_target`.

import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { readdirSync, readFileSync } from "node:fs"
import { test } from "node:test"

import { sortChanges } from "./classify.mjs"
import { codeownersProblems } from "./run.mjs"

const ROOT = new URL("../../", import.meta.url)
const read = (path) => readFileSync(new URL(path, ROOT), "utf8")
const config = JSON.parse(read(".github/guardrails.json"))

/** CODEOWNERS' rules: `[{ pattern, owners }]`. */
function codeowners(text) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => {
      const [pattern, ...owners] = line.split(/\s+/)
      return { pattern, owners }
    })
}

const rules = codeowners(read(".github/CODEOWNERS"))
// Only root directories (`/dir/`), whose matching is plain: a path is owned
// when it starts with one.
const owned = (path) => rules.some(({ pattern }) => path.startsWith(pattern.slice(1)))

const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8" }).split("\0").filter(Boolean)

test("CODEOWNERS names the maintainer for root directories only", () => {
  // As the check reads it on main: otherwise nothing is delivery.
  assert.deepEqual(codeownersProblems(read(".github/CODEOWNERS"), config.maintainer), [])
  for (const { pattern, owners } of rules) {
    assert.match(pattern, /^\/[a-z0-9._-]+\/$/, pattern)
    assert.deepEqual(owners, [`@${config.maintainer}`], pattern)
  }
})

test("every file the guardrails workflow runs or reads is owned", () => {
  const runs = [
    ".github/workflows/guardrails.yml",
    ".github/guardrails.json",
    ".github/CODEOWNERS",
    ...tracked.filter((p) => p.startsWith("scripts/guardrails/")),
  ]
  assert.ok(runs.includes("scripts/guardrails/run.mjs"))
  for (const path of runs) assert.ok(owned(path), `${path} has no owner`)
  // And every workflow: a job of another one could report a check's name.
  for (const file of readdirSync(new URL(".github/workflows/", ROOT))) assert.ok(owned(`.github/workflows/${file}`), file)
})

test("nothing owned is delivery: CODEOWNERS asks no review the check wouldn't", () => {
  const ownedFiles = tracked.filter(owned)
  assert.ok(ownedFiles.length > 10)
  const text = (p) => (tracked.includes(p) ? read(p) : null)
  for (const path of ownedFiles) {
    const { delivery } = sortChanges({ files: [{ status: "M", path, mode: "100644" }], read: { base: text, head: text }, basePaths: tracked, releaseAuthor: false })
    assert.equal(delivery, false, `${path} is delivery but owned`)
  }
})

test("no workflow runs on pull_request_target; guardrails runs on pull requests and reviews only", () => {
  for (const file of readdirSync(new URL(".github/workflows/", ROOT)).filter((f) => /\.ya?ml$/.test(f))) {
    // Comments aside: a workflow may explain why it doesn't use it.
    const text = read(`.github/workflows/${file}`)
      .split("\n")
      .filter((line) => !/^\s*#/.test(line))
      .join("\n")
    assert.doesNotMatch(text, /\bpull_request_target\b/, file)
  }
  const on = read(".github/workflows/guardrails.yml").match(/^on:\n((?:[ #].*\n|\n)*)/m)[1]
  const events = [...on.matchAll(/^ {2}([a-z_]+):/gm)].map((m) => m[1])
  assert.deepEqual(events, ["pull_request", "pull_request_review"])
})
