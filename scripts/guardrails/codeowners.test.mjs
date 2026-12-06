// .github/CODEOWNERS and the `guardrails` workflow (ADR 0028, decision 3).
// The workflow runs on `pull_request` and `pull_request_review`, as the pull
// request's merge commit has it, and its checker as main's tip has it.
// CODEOWNERS gives the maintainer every path where a change is always a
// guardrail, and main's ruleset requires the code owner's review: there,
// their approval is needed whatever a check of that name says. This holds
// that:
//   - every file the workflow runs or reads is the maintainer's;
//   - a tracked file is owned exactly when every change to it, from its
//     text on the base, is a guardrail (left as it is, emptied, edited,
//     removed), so CODEOWNERS asks no review the check wouldn't, and misses
//     no path the check guards whatever the edit;
//   - a new file that CODEOWNERS gives the maintainer is a guardrail too;
//   - no workflow runs on `pull_request_target`.

import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { readdirSync, readFileSync } from "node:fs"
import { test } from "node:test"

import { sortChanges } from "./classify.mjs"
import { codeownersOf, codeownersProblems, codeownersRules } from "./run.mjs"

const ROOT = new URL("../../", import.meta.url)
const read = (path) => readFileSync(new URL(path, ROOT), "utf8")
const config = JSON.parse(read(".github/guardrails.json"))

const rules = codeownersRules(read(".github/CODEOWNERS"))
const owned = (path) => codeownersOf(rules, path).length > 0

const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8" }).split("\0").filter(Boolean)

test("CODEOWNERS names the maintainer or no one, as the check reads it on main", () => {
  // Otherwise nothing is delivery.
  assert.deepEqual(codeownersProblems(read(".github/CODEOWNERS"), config.maintainer), [])
  for (const { pattern, owners } of rules) assert.ok(owners.length === 0 || owners.join() === `@${config.maintainer}`, pattern)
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

const trackedSet = new Set(tracked)
const texts = new Map()
const text = (p) => {
  if (!trackedSet.has(p)) return null
  if (!texts.has(p)) texts.set(p, read(p))
  return texts.get(p)
}
/** Whether a change to `path` (`status`, from `base` to `head`, null for none) is a guardrail. */
function guardrail(path, status, base, head) {
  const side = (own) => (p) => (p === path ? own : text(p))
  const files = [{ status, path, mode: status === "D" ? "000000" : "100644" }]
  const basePaths = status === "A" ? tracked.filter((p) => p !== path) : tracked
  return !sortChanges({ files, read: { base: side(base), head: side(head) }, basePaths, releaseAuthor: false }).delivery
}
/**
 * Whether every change to a tracked file is a guardrail, from its text on
 * the base (the only one GitHub and the check see): left as it is (what
 * its path alone decides), emptied, edited, or removed. One of them as
 * delivery is enough to leave it to the check.
 */
function always(path) {
  const base = text(path)
  return [
    ["M", base, base],
    ["M", base, ""],
    ["M", base, `${base}\n`],
    ["D", base, null],
  ].every(([status, from, to]) => guardrail(path, status, from, to))
}

test("a tracked file is owned exactly when every change to it is a guardrail", () => {
  const ownedFiles = tracked.filter(owned)
  assert.ok(ownedFiles.length > 100 && ownedFiles.length < tracked.length)
  const asksMore = tracked.filter((p) => owned(p) && !always(p))
  const misses = tracked.filter((p) => !owned(p) && always(p))
  assert.deepEqual(asksMore, [], "owned, but a change to it can be delivery: give it no owner")
  assert.deepEqual(misses, [], "every change to it is a guardrail, but it has no owner: give it the maintainer")
})

test("a new file CODEOWNERS gives the maintainer is a guardrail", () => {
  const dirs = new Set(["", ...tracked.map((p) => p.split("/").slice(0, -1).join("/"))])
  const names = ["new.md", "new.ts", "new.test.ts", "new.json", "new.yaml", "package.json", "SPEC.md"]
  const paths = [...dirs].flatMap((d) => names.map((n) => (d ? `${d}/${n}` : n))).filter((p) => !trackedSet.has(p))
  assert.ok(paths.some((p) => !owned(p)) && paths.some(owned))
  assert.deepEqual(
    paths.filter((p) => owned(p) && !guardrail(p, "A", null, "")),
    [],
  )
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
