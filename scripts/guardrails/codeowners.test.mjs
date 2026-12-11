// .github/CODEOWNERS and the `guardrails` workflow (ADR 0031, decision 4).
// The workflow runs on `pull_request` and `pull_request_review`, as the pull
// request's merge commit has it, and its checker as main's tip has it.
// CODEOWNERS gives the maintainer the paths where every change weakens an
// install's defences, the one thing the check still blocks: once main's
// ruleset requires the code owner's review, that is a second lock. This
// holds that:
//   - a tracked file is owned exactly when every change to it, from its
//     text on the base, is blocked (left as it is, emptied, edited,
//     removed), so CODEOWNERS asks no review the check wouldn't, and misses
//     no path the check always blocks;
//   - a new file at such a path is blocked and owned, and a new file
//     CODEOWNERS owns is blocked;
//   - no workflow runs on `pull_request_target`.

import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { readdirSync, readFileSync } from "node:fs"
import { test } from "node:test"

import { sortChanges } from "./classify.mjs"
import { codeownersOf, codeownersProblems, codeownersRules, SENTINELS } from "./run.mjs"

const ROOT = new URL("../../", import.meta.url)
const read = (path) => readFileSync(new URL(path, ROOT), "utf8")
const config = JSON.parse(read(".github/guardrails.json"))

const rules = codeownersRules(read(".github/CODEOWNERS"))
const owned = (path) => codeownersOf(rules, path).length > 0

const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8" }).split("\0").filter(Boolean)

test("CODEOWNERS names the maintainer or no one, and holds the paths that always block, as the check reads it on main", () => {
  assert.deepEqual(codeownersProblems(read(".github/CODEOWNERS"), config.maintainer), [])
  for (const { pattern, owners } of rules) assert.ok(owners.length === 0 || owners.join() === `@${config.maintainer}`, pattern)
  for (const path of SENTINELS) assert.ok(blocks(path, "A", null, "x"), `${path} isn't always blocked`)
})

const trackedSet = new Set(tracked)
const texts = new Map()
const text = (p) => {
  if (!trackedSet.has(p)) return null
  if (!texts.has(p)) texts.set(p, read(p))
  return texts.get(p)
}
/** Whether a change to `path` (`status`, from `base` to `head`, null for none) is blocked. */
function blocks(path, status, base, head) {
  const side = (own) => (p) => (p === path ? own : text(p))
  const files = [{ status, path, mode: status === "D" ? "000000" : "100644" }]
  const basePaths = status === "A" ? tracked.filter((p) => p !== path) : tracked
  return sortChanges({ files, read: { base: side(base), head: side(head) }, basePaths, releaseAuthor: false }).blocked.length > 0
}
/**
 * Whether every change to a tracked file is blocked, from its text on the
 * base (the only one GitHub and the check see): left as it is (what its
 * path alone decides), added again (GitHub can't tell an added file from a
 * changed one), emptied, edited, or removed. One of them not blocked is
 * enough to leave it to the check.
 */
function always(path, base = text(path)) {
  return [
    ["M", base, base],
    ["A", base, base],
    ["M", base, ""],
    ["M", base, `${base}\n`],
    ["D", base, null],
  ].every(([status, from, to]) => blocks(path, status, from, to))
}

test("a tracked file is owned exactly when every change to it is blocked", () => {
  const ownedFiles = tracked.filter(owned)
  assert.ok(ownedFiles.includes(".githooks/pre-push") && ownedFiles.length < 20)
  const asksMore = tracked.filter((p) => owned(p) && !always(p))
  const misses = tracked.filter((p) => !owned(p) && always(p))
  assert.deepEqual(asksMore, [], "owned, but a change to it isn't blocked: give it no owner")
  assert.deepEqual(misses, [], "every change to it is blocked, but it has no owner: give it the maintainer")
})

test("a new file where the check always blocks is the maintainer's; elsewhere, no one's", () => {
  const dirs = ["", "docs/history", "apps/www", "widgets/map", "packages/core", "packages/core/tests/unit", "widgets/_shared"]
  const always = [".npmrc", ".pnpmfile.cjs", ".pnpmfile.mjs"]
  const paths = [...dirs.flatMap((d) => always.map((n) => (d ? `${d}/${n}` : n))), ".githooks/pre-commit", ".githooks/post-checkout"].filter((p) => !trackedSet.has(p))
  for (const p of paths) assert.ok(blocks(p, "A", null, ""), `${p} isn't blocked`)
  assert.deepEqual(paths.filter((p) => !owned(p)), [])
  // What was the maintainer's before ADR 0031 is a warning now: no owner.
  const warned = ["AGENTS.md", ".claude/settings.json", ".github/workflows/x.yml", "scripts/guardrails/classify.mjs", "eslint.config.js", "tsconfig.json", "docs/decisions/9999-x.md", "widgets/map/index.html"]
  assert.deepEqual(warned.filter(owned), [])
  for (const p of warned) assert.equal(blocks(p, trackedSet.has(p) ? "M" : "A", text(p), `${text(p) ?? ""}\n`), false, p)
})

test("a new file CODEOWNERS gives the maintainer is blocked", () => {
  const dirs = new Set(["", ...tracked.map((p) => p.split("/").slice(0, -1).join("/"))])
  const names = ["new.md", "new.ts", "new.json", "package.json", ".npmrc", ".pnpmfile.cjs"]
  const paths = [...dirs].flatMap((d) => names.map((n) => (d ? `${d}/${n}` : n))).filter((p) => !trackedSet.has(p))
  assert.ok(paths.some((p) => !owned(p)) && paths.some(owned))
  assert.deepEqual(
    paths.filter((p) => owned(p) && !blocks(p, "A", null, "")),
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

test("the checks pass on a warning: guardrails.yml accepts success or neutral, nothing else", () => {
  const yml = read(".github/workflows/guardrails.yml")
  for (const name of ["guardrails", "tests"]) {
    assert.match(yml, new RegExp(`jq -r \\.${name}\\.conclusion\\)"\\n[^\\n]*\\n[^\\n]*\\n\\s*\\[ "\\$conclusion" = success \\] \\|\\| \\[ "\\$conclusion" = neutral \\]\\n`))
  }
})
