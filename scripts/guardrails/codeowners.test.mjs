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
import { codeownersOf, codeownersPattern, codeownersProblems, codeownersRules } from "./run.mjs"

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
 * its path alone decides), added again (GitHub can't tell an added file
 * from a changed one), emptied, edited, or removed. One of them as
 * delivery is enough to leave it to the check.
 */
function always(path, base = text(path)) {
  return [
    ["M", base, base],
    // The file's text stays readable at the base, so what imports it is
    // still in the guarded closure.
    ["A", base, base],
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

test("a pending changeset leaves no file the check guards without an owner", () => {
  // main often holds one until the Version Packages pull request: only adding
  // it is delivery, and it must stay without an owner.
  const path = ".changeset/calm-cats-run.md"
  assert.equal(owned(path), false)
  assert.equal(always(path, '---\n"grist-widget-sdk": patch\n---\n\nA fix.\n'), false)
})

test("a new file where the check's path rules guard it is the maintainer's", () => {
  const dirs = ["", "docs/history", "apps/www/content/docs", "widgets/map/src", "packages/core/src", "packages/core/tests/unit", "widgets/_shared"]
  const anywhere = [
    "AGENTS.md",
    "CLAUDE.md",
    "CLAUDE.local.md",
    ".claude/x.md",
    ".github/x.yml",
    ".githooks/pre-commit",
    ".npmrc",
    ".mcp.json",
    ".nvmrc",
    "CODEOWNERS",
    "package.json",
    "pnpm-workspace.yaml",
    "pnpm-lock.yaml",
    // A tool reads these from the linted, built or tested files' directory.
    "eslint.config.js",
    "vitest.config.ts",
    "vite.config.mts",
    "tsconfig.json",
    "tsconfig.snippets.json",
    "vitest.workspace.ts",
    // Resolved from the importing file's directory upward.
    "node_modules/vitest/index.js",
  ]
  const shared = ["vite.ts", "testing.ts", "csp.new.ts", "plugin-api.new.mjs", "plugin-api-v2/x.js", "plugin-api/new.js", "eslint.config.ts", "tsconfig.new.json", "components.json"]
  // A package the base doesn't have, and a file of the API report's folder
  // that isn't the report, are the maintainer's (ADR 0030).
  const elsewhere = ["packages/new/src/x.mjs", "packages/new/bin/x.mjs", "packages/new/README.md", "packages/new/tests/x.test.mjs", "packages/core/api/run.mjs"]
  const paths = [...dirs.flatMap((d) => anywhere.map((n) => (d ? `${d}/${n}` : n))), ...shared.map((n) => `widgets/_shared/${n}`), ...elsewhere].filter((p) => !trackedSet.has(p))
  for (const p of paths) assert.ok(guardrail(p, "A", null, ""), `${p} isn't a guardrail`)
  assert.deepEqual(paths.filter((p) => !owned(p)), [])
})

test("every rule with no owner matches a tracked file", () => {
  // A widget retired, its lines kept, would leave a slug made again later to
  // the check alone.
  const stale = rules.filter((r) => r.owners.length === 0 && !tracked.some((p) => codeownersPattern(r.pattern).test(p)))
  assert.deepEqual(
    stale.map((r) => r.pattern),
    [],
  )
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
