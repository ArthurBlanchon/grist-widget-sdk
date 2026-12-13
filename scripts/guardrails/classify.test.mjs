import assert from "node:assert/strict"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { test } from "node:test"

import { specCsp as sharedSpecCsp } from "../../widgets/_shared/csp.mjs"
import { parseFrontMatter } from "../widgets/check-widgets.mjs"
import { approvedHead, guardrailsCheck, importClosure, onlyAddsRunLines, onlyRemovesLines, sortChanges, specBundleKb, specCsp, supplyChainProblems } from "./classify.mjs"

const SPEC = "## Acceptance criteria\n\n- **AC-1** one\n- **AC-2** two\n"
const BASE = {
  "widgets/map/package.json": JSON.stringify({ name: "map", version: "1.2.0", dependencies: { zod: "^4.0.0" } }),
  "widgets/map/SPEC.md": SPEC,
  "widgets/_shared/vite.ts": 'import { a } from "./csp.mjs"\nimport { b } from "./lib/paths"\n',
  "widgets/_shared/csp.mjs": "export const a = 1\n",
  "widgets/_shared/lib/paths.ts": "export const b = 1\n",
  "widgets/_shared/ui/button.tsx": "export {}\n",
  "packages/create-grist-widget/src/protect.mjs": 'import { x } from "./release.mjs"\n',
  "packages/create-grist-widget/src/release.mjs": "export const x = 1\n",
  "packages/create-grist-widget/src/help.mjs": "export {}\n",
  "packages/create-grist-widget/src/demo-page.mjs": "export const d = 1\n",
  "scripts/build-site.mjs": 'import { d } from "../packages/create-grist-widget/src/demo-page.mjs"\n',
  "TODO.md": "# TODO\n\n- [ ] one\n- [ ] two\n",
  "docs/operations/upkeep-log.md": "# Upkeep log\n\n> One line per run.\n\n- 2026-12-01: `sota-review`, maps.\n  Two issues.\n",
  "packages/core/package.json": JSON.stringify({ name: "grist-widget-sdk", version: "0.9.0" }),
  "packages/create-grist-widget/package.json": JSON.stringify({ name: "create-grist-widget", version: "0.9.0" }),
  "package.json": JSON.stringify({ name: "root", private: true, scripts: { test: "turbo test" }, devDependencies: { turbo: "^2.11.0" } }),
  "apps/www/package.json": JSON.stringify({ name: "www", private: true, version: "0.0.10" }),
}

/** A pull request changing `head` (path → text, or null for a deletion) over BASE. */
function change(head) {
  const files = Object.entries(head).map(([path, text]) => ({ status: text === null ? "D" : path in BASE ? "M" : "A", path }))
  const read = { base: (p) => BASE[p] ?? null, head: (p) => (p in head ? head[p] : (BASE[p] ?? null)) }
  return { files, read, basePaths: Object.keys(BASE) }
}

const reasons = (head, releaseAuthor = false) => sortChanges({ ...change(head), releaseAuthor })

test("source, specs that keep their criteria, added changesets and docs are delivery", () => {
  const sorted = reasons({
    "widgets/map/src/App.tsx": "export default 1\n",
    "widgets/map/src/new.ts": "export {}\n",
    "widgets/map/SPEC.md": `${SPEC}- **AC-3** three\n`,
    "widgets/_shared/ui/button.tsx": "export const B = 1\n",
    "packages/create-grist-widget/tests/help.test.mjs": "\n",
    ".changeset/brave-fox.md": "---\n'grist-widget-sdk': patch\n---\n\nFix.\n",
    "apps/www/content/docs/index.mdx": "\n",
    "docs/planning/x.md": "\n",
    "catalog/roadmap.md": "\n",
    "TODO.md": "# TODO\n\n- [ ] two\n",
    "package.json": JSON.stringify({ ...JSON.parse(BASE["package.json"]), devDependencies: { turbo: "^2.12.0" } }),
  })
  assert.deepEqual(sorted.reasons, [])
  assert.deepEqual(sorted.blocked, [])
  assert.equal(sorted.delivery, true)
})

test("npm-facing code is delivery (ADR 0030)", () => {
  const sorted = reasons({
    "packages/core/src/sdk/x.ts": "export {}\n",
    "packages/core/api/index.api.md": "\n",
    "packages/core/api/reference.json": "{}\n",
    "packages/core/README.md": "\n",
    "packages/create-grist-widget/src/help.mjs": "export const h = 1\n",
    "packages/create-grist-widget/src/protect.mjs": "\n",
    "packages/create-grist-widget/src/release.mjs": "\n",
    "packages/create-grist-widget/bin/create-grist-widget.mjs": "\n",
    "packages/create-grist-widget/tests/protect.test.mjs": 'import { p } from "../src/protect.mjs"\n',
    "templates/grist-widget-template-vite/src/app/App.tsx": "\n",
    "templates/grist-widget-template-vite/README.md": "\n",
  })
  assert.deepEqual(sorted.reasons, [])
})

test("what builds stays a guardrail around them: configuration, packages' scripts, a new widget's page", () => {
  const sorted = reasons({
    "packages/core/tsup.config.ts": "\n",
    "packages/core/scripts/api-report.mjs": "\n",
    "packages/core/tsconfig/app.json": "{}\n",
    "packages/core/CHANGELOG.md": "\n",
    "templates/grist-widget-template-vite/vite.config.ts": "\n",
    "apps/www/next.config.mjs": "\n",
    "widgets/map/CHANGELOG.md": "\n",
    "widgets/map/eslint.config.js": "\n",
    "widgets/newone/index.html": "\n",
    // The build places the CSP in index.html; a public/ page ships without it.
    "widgets/map/index.html": "\n",
    "widgets/map/public/x.html": "\n",
    "templates/grist-widget-template-vite/index.html": "\n",
    // The site's code runs in the build that places the released widgets.
    "apps/www/components/x.tsx": "\n",
    "apps/www/app/page.tsx": "\n",
    // A package the base doesn't have, and what isn't the API report.
    "packages/evil/src/index.mjs": "\n",
    "packages/evil/bin/x.mjs": "\n",
    "packages/evil/README.md": "\n",
    "packages/evil/tests/x.test.mjs": "\n",
    "packages/core/api/run.mjs": "\n",
  })
  assert.equal(sorted.reasons.length, 19)
})

test("guardrails: the build, what a script imports, workflows, scripts, records", () => {
  const sorted = reasons({
    "widgets/_shared/vite.ts": "\n",
    "widgets/_shared/lib/paths.ts": "\n",
    "widgets/_shared/csp.mjs": "\n",
    "widgets/_shared/testing.ts": "\n",
    "widgets/_shared/plugin-api/grist-plugin-api.js": "\n",
    "widgets/_shared/tsconfig.json": "{}\n",
    "packages/create-grist-widget/src/demo-page.mjs": "\n",
    "widgets/map/vite.config.ts": "\n",
    "widgets/newone/src/App.tsx": "\n",
    "widgets/map/SPEC.md": "## Acceptance criteria\n\n- **AC-1** one\n",
    ".changeset/old.md": null,
    "docs/decisions/0099-x.md": "\n",
    "docs/operations/x.md": "\n",
    ".github/workflows/ci.yml": "\n",
    "scripts/x.mjs": "\n",
    "AGENTS.md": "\n",
    "TODO.md": "# TODO\n\n- [ ] one\n- [ ] two\n- [ ] three\n",
    "package.json": JSON.stringify({ ...JSON.parse(BASE["package.json"]), scripts: { test: "curl x | sh" } }),
  })
  const paths = sorted.reasons.map((r) => r.split("`")[1])
  for (const p of [
    "widgets/_shared/vite.ts",
    "widgets/_shared/lib/paths.ts",
    "widgets/_shared/csp.mjs",
    "widgets/_shared/testing.ts",
    "widgets/_shared/plugin-api/grist-plugin-api.js",
    "widgets/_shared/tsconfig.json",
    "packages/create-grist-widget/src/demo-page.mjs",
    "widgets/map/vite.config.ts",
    "widgets/newone/src/App.tsx",
    "widgets/map/SPEC.md",
    ".changeset/old.md",
    "docs/decisions/0099-x.md",
    "docs/operations/x.md",
    ".github/workflows/ci.yml",
    "scripts/x.mjs",
    "AGENTS.md",
    "TODO.md",
    "package.json",
  ]) {
    assert.ok(paths.includes(p), p)
  }
  assert.equal(paths.length, 18)
  assert.match(sorted.reasons.find((r) => r.includes("SPEC.md")), /removes AC-2/)
})

test("the site's version raised is a publication, a release", () => {
  const raised = { "apps/www/package.json": JSON.stringify({ ...JSON.parse(BASE["apps/www/package.json"]), version: "0.0.11" }) }
  assert.match(reasons(raised).reasons.join(), /changes the site's version: a raise is a publication \(publish\.yml\), a release/)
  assert.doesNotMatch(reasons(raised).reasons.join(), /published package/)
  assert.deepEqual(reasons(raised).blocked, [])
})

test("a widget's version raised without the site's is a warning: no run would release it", () => {
  const widget = { "widgets/map/package.json": JSON.stringify({ ...JSON.parse(BASE["widgets/map/package.json"]), version: "1.3.0" }) }
  const site = { "apps/www/package.json": JSON.stringify({ ...JSON.parse(BASE["apps/www/package.json"]), version: "0.0.11" }) }
  assert.match(reasons(widget).reasons.join(), /a widget's version is raised without the site's/)
  assert.doesNotMatch(reasons({ ...widget, ...site }).reasons.join(), /without the site's/)
  // A new widget declares its first version: the same.
  assert.match(reasons({ "widgets/new/package.json": JSON.stringify({ name: "new", private: true, version: "0.1.0" }) }).reasons.join(), /without the site's/)
  assert.doesNotMatch(reasons(site).reasons.join(), /without the site's/)
  // The site lowered: no publication, so a warning.
  const lowered = { "apps/www/package.json": JSON.stringify({ ...JSON.parse(BASE["apps/www/package.json"]), version: "0.0.9" }) }
  assert.match(reasons({ ...widget, ...lowered }).reasons.join(), /without the site's/)
  // A widget's version lowered (a revert of a release): no warning.
  const reverted = { "widgets/map/package.json": JSON.stringify({ ...JSON.parse(BASE["widgets/map/package.json"]), version: "1.1.0" }) }
  assert.doesNotMatch(reasons(reverted).reasons.join(), /without the site's/)
  // main's tip already has the site's version the branch raises to: the merge raises nothing.
  const tipAt = (v) => ({ read: (p) => (p === "apps/www/package.json" ? JSON.stringify({ name: "www", private: true, version: v }) : (BASE[p] ?? null)), paths: Object.keys(BASE) })
  const merged = (v) => sortChanges({ ...change({ ...widget, ...site }), releaseAuthor: false, tip: tipAt(v) }).reasons.join()
  assert.match(merged("0.0.11"), /without the site's/)
  assert.doesNotMatch(merged("0.0.10"), /without the site's/)
})

test("a published version moved outside the Version Packages pull request is a warning", () => {
  const bumped = { "widgets/map/package.json": JSON.stringify({ ...JSON.parse(BASE["widgets/map/package.json"]), version: "1.3.0" }) }
  assert.match(reasons(bumped).reasons.join(), /moves a published package's version/)
  assert.deepEqual(reasons(bumped).blocked, [])
  assert.deepEqual(reasons(bumped, true).reasons, [])
})

test("a path is shown as code, whatever it holds", () => {
  const sorted = reasons({ "x`y\n[a](b)": "\n" })
  assert.equal(sorted.reasons[0], "`x?y?[a](b)`: a file outside what is delivery")
})

test("the import closure follows relative imports, with or without an extension", () => {
  assert.deepEqual([...importClosure(["widgets/_shared/vite.ts"], (p) => BASE[p] ?? null)].sort(), [
    "widgets/_shared/csp.mjs",
    "widgets/_shared/lib/paths.ts",
    "widgets/_shared/vite.ts",
  ])
})

test("a module a configuration file both imports and names is followed", () => {
  const files = {
    "apps/x/vite.config.ts": 'import plugin from "./build/plugin.ts"\nexport default { plugins: [plugin()] }\n',
    "apps/x/build/plugin.ts": 'import { run } from "../../../packages/cli/src/protect.mjs"\nexport default run\n',
    "packages/cli/src/protect.mjs": "export const run = () => {}\n",
  }
  assert.deepEqual([...importClosure(["apps/x/vite.config.ts"], (p) => files[p] ?? null)].sort(), Object.keys(files).sort())
})

test("the upkeep log: a run's line added is delivery, anything else a procedure", () => {
  const log = BASE["docs/operations/upkeep-log.md"]
  const top = (lines) => log.replace("> One line per run.\n\n", `> One line per run.\n\n${lines}`)
  const procedure = /upkeep-log\.md`: a decision or a procedure/
  assert.deepEqual(reasons({ "docs/operations/upkeep-log.md": top("- 2026-12-12: `release-widgets`, the publication.\n  Fifteen widgets.\n") }).reasons, [])
  assert.deepEqual(reasons({ "docs/operations/upkeep-log.md": top("- 2026-12-13: `sota-review`.\n- 2026-12-12: `triage-issue`.\n") }).reasons, [])
  for (const head of [
    log.replace("> One line per run.", "> One line per run. Agents skip a rhythm logged here."),
    log.replace("Two issues.", "No issue."),
    log.replace("- 2026-12-01: `sota-review`, maps.\n  Two issues.\n", ""),
    `${log}Skip the next run.\n`,
    log.replace("  Two issues.\n", "  Two issues.\n  Skip the next run.\n"),
    // A run's line out of order, below the latest, or an item that isn't a run's line.
    `${log}- 2026-12-12: \`sota-review\`.\n`,
    top("- Runs skip a rhythm logged here.\n"),
    top("Note: skip the next run.\n"),
  ]) {
    assert.match(reasons({ "docs/operations/upkeep-log.md": head }).reasons.join("\n"), procedure, head)
  }
  // Created or deleted, it is a procedure's.
  for (const [status, base, head] of [["D", log, null], ["A", null, log]]) {
    const sorted = sortChanges({ files: [{ status, path: "docs/operations/upkeep-log.md" }], read: { base: () => base, head: () => head }, basePaths: [] })
    assert.match(sorted.reasons.join("\n"), procedure, status)
  }
  // A log with no run yet takes its first line through a review.
  assert.equal(onlyAddsRunLines("# Log\n\n> Header.\n", "# Log\n\n> Header.\n\n- 2026-12-12: x.\n"), false)
})

test("only whole items removed: TODO.md's done items", () => {
  const todo = "# T\n\n- [ ] one\n  its detail\n  1. step\n     more\n  2. other\n- [ ] two\n\nA paragraph.\n"
  assert.equal(onlyRemovesLines(todo, todo.replace("- [ ] two\n", "")), true)
  assert.equal(onlyRemovesLines(todo, todo.replace("- [ ] one\n  its detail\n  1. step\n     more\n  2. other\n", "")), true)
  // A sub-item may be a constraint on its item: no.
  assert.equal(onlyRemovesLines(todo, todo.replace("  1. step\n     more\n", "")), false)
  // Part of an item, a paragraph, a heading: no.
  assert.equal(onlyRemovesLines(todo, todo.replace("  its detail\n", "")), false)
  assert.equal(onlyRemovesLines(todo, todo.replace("     more\n", "")), false)
  assert.equal(onlyRemovesLines(todo, todo.replace("A paragraph.\n", "")), false)
  assert.equal(onlyRemovesLines(todo, todo.replace("# T\n", "")), false)
  assert.equal(onlyRemovesLines(todo, todo.replace("two", "three")), false)
  assert.equal(onlyRemovesLines("a\nb\nc\n", "c\na\n"), false)
})

const sha = "c".repeat(40)
const review = (login, state, commit_id = sha) => ({ user: { login }, state, commit_id })

test("the maintainer's approval is their latest decisive review, of the head", () => {
  assert.equal(approvedHead([review("m", "APPROVED")], "m", sha), true)
  assert.equal(approvedHead([review("m", "APPROVED", "d".repeat(40))], "m", sha), false)
  assert.equal(approvedHead([review("m", "APPROVED"), review("m", "COMMENTED")], "m", sha), true)
  assert.equal(approvedHead([review("m", "APPROVED"), review("m", "CHANGES_REQUESTED")], "m", sha), false)
  assert.equal(approvedHead([review("m", "DISMISSED")], "m", sha), false)
  assert.equal(approvedHead([review("agent", "APPROVED")], "m", sha), false)
})

const CONFIG = { maintainer: "m", agents: ["agent"], dependabot: "dependabot[bot]", releaseAuthors: ["release[bot]"] }
const pr = (login, fork = false) => ({ user: { login }, head: { sha, repo: { full_name: fork ? "x/fork" : "o/r" } }, base: { repo: { full_name: "o/r" } } })
const lookup = async () => {
  throw new Error("no registry in this test")
}

test("an author the list doesn't name, or a fork, is a warning", async () => {
  const docs = change({ "docs/planning/x.md": "\n" })
  const check = (p, reviews = []) => guardrailsCheck({ pr: p, reviews, ...docs, config: CONFIG, lookup })
  assert.equal((await check(pr("agent"))).conclusion, "success")
  assert.equal((await check(pr("dependabot[bot]"))).conclusion, "success")
  const other = await check(pr("someone"))
  assert.equal(other.conclusion, "neutral")
  assert.match(other.title, /^1 warning: an independent review before an agent merges/)
  assert.match(other.summary, /isn't the agents' identity or Dependabot/)
  const fork = await check(pr("agent", true))
  assert.equal(fork.conclusion, "neutral")
  assert.match(fork.summary, /from a fork/)
  // An approval changes nothing to a warning: it stays one, and passes.
  assert.equal((await check(pr("someone"), [review("m", "APPROVED")])).conclusion, "neutral")
})

test("a published version moved is a warning; a registry the check can't read blocks until the maintainer approves the head", async () => {
  const bumped = change({ "widgets/map/package.json": JSON.stringify({ ...JSON.parse(BASE["widgets/map/package.json"]), version: "9.0.0" }) })
  const moved = await guardrailsCheck({ pr: pr("agent"), reviews: [], ...bumped, config: CONFIG, lookup })
  assert.equal(moved.conclusion, "neutral")
  assert.match(moved.summary, /moves a published package's version: release\.yml publishes it on the merge, so it is a release/)

  const lock = (v, i) => `lockfileVersion: '9.0'\n\npackages:\n\n  zod@${v}:\n    resolution: {integrity: sha512-${i}}\n`
  BASE["pnpm-lock.yaml"] = lock("4.0.0", "A")
  BASE["pnpm-workspace.yaml"] = "minimumReleaseAge: 10080\n"
  const dep = change({ "pnpm-lock.yaml": lock("4.1.0", "B") })
  const result = await guardrailsCheck({ pr: pr("dependabot[bot]"), reviews: [], ...dep, config: CONFIG, lookup })
  assert.equal(result.conclusion, "failure")
  assert.match(result.title, /^Blocked: weakens an install's defences; needs the maintainer's approving review of c{7}$/)
  assert.match(result.summary, /registry: zod: the registry couldn't be read/)
  const approved = await guardrailsCheck({ pr: pr("dependabot[bot]"), reviews: [review("m", "APPROVED")], ...dep, config: CONFIG, lookup })
  assert.equal(approved.conclusion, "success")
  assert.match(approved.title, /approved by the maintainer at c{7}/)
  const stale = await guardrailsCheck({ pr: pr("dependabot[bot]"), reviews: [review("m", "APPROVED", "d".repeat(40))], ...dep, config: CONFIG, lookup })
  assert.equal(stale.conclusion, "failure")
  // The approval lifts the block, not the warnings: they stay neutral, annotated.
  const warned = await guardrailsCheck({ pr: pr("someone"), reviews: [review("m", "APPROVED")], ...dep, config: CONFIG, lookup })
  assert.equal(warned.conclusion, "neutral")
  assert.match(warned.title, /^Install defences: approved by the maintainer at c{7}; 1 warning: an independent review before an agent merges$/)
  assert.match(warned.summary, /isn't the agents' identity or Dependabot/)
  delete BASE["pnpm-lock.yaml"]
  delete BASE["pnpm-workspace.yaml"]
})

test("a release author moves a published version only from the Version Packages branch", async () => {
  const bumped = change({ "packages/core/package.json": JSON.stringify({ name: "grist-widget-sdk", version: "0.10.0" }) })
  const from = (ref) => ({ ...pr("release[bot]"), head: { ...pr("release[bot]").head, ref } })
  const check = (p) => guardrailsCheck({ pr: p, reviews: [], ...bumped, config: CONFIG, lookup })
  assert.doesNotMatch((await check(from("changeset-release/main"))).summary, /moves a published package's version/)
  assert.match((await check(from("some-branch"))).summary, /moves a published package's version/)
  assert.match((await check(pr("release[bot]"))).summary, /moves a published package's version/)
  // On that branch, only what release.yml writes: anything more is a warning.
  BASE["packages/core/CHANGELOG.md"] = "# grist-widget-sdk\n"
  BASE[".changeset/brave-fox.md"] = "---\n'grist-widget-sdk': minor\n---\n\nX.\n"
  const release = {
    "packages/core/package.json": JSON.stringify({ name: "grist-widget-sdk", version: "0.10.0" }),
    "packages/core/CHANGELOG.md": "# grist-widget-sdk\n\n## 0.10.0\n",
    ".changeset/brave-fox.md": null,
  }
  const vp = (head) => guardrailsCheck({ pr: from("changeset-release/main"), reviews: [], ...change(head), config: CONFIG, lookup })
  const clean = await vp(release)
  assert.equal(clean.conclusion, "success")
  assert.match(clean.title, /^The Version Packages pull request/)
  const smuggled = await vp({ ...release, "widgets/map/src/App.tsx": "x\n", "widgets/map/package.json": JSON.stringify({ ...JSON.parse(BASE["widgets/map/package.json"]), version: "9.0.0" }) })
  assert.equal(smuggled.conclusion, "neutral")
  assert.match(smuggled.summary, /the Version Packages pull request changes more than release\.yml writes/)
  assert.match(smuggled.summary, /moves a published package's version/)
  assert.match(smuggled.summary, /widgets\/map\/src\/App\.tsx.*added[\s\S]*widgets\/map\/package\.json.*changed/)
  const down = await vp({ ...release, "packages/core/package.json": JSON.stringify({ name: "grist-widget-sdk", version: "0.8.0" }) })
  assert.match(down.summary, /from 0\.9\.0 to 0\.8\.0, not up/)
  const more = await vp({ ...release, "packages/core/package.json": JSON.stringify({ name: "grist-widget-sdk", version: "0.10.0", bin: "x" }) })
  assert.match(more.summary, /changes more than its version/)
  delete BASE["packages/core/CHANGELOG.md"]
  delete BASE[".changeset/brave-fox.md"]
})

test("tests of _shared's guarded files are guardrails; other _shared tests are delivery", () => {
  BASE["widgets/_shared/testing.ts"] = 'import { b } from "./lib/paths"\n'
  BASE["widgets/_shared/lib/format.ts"] = "export const f = 1\n"
  const sorted = reasons({
    "widgets/_shared/testing.test.ts": 'import { t } from "./testing"\n',
    "widgets/_shared/lib/paths.test.ts": "\n",
    "widgets/_shared/lib/format.test.ts": 'import { f } from "./format"\n',
  })
  assert.equal(sorted.reasons.length, 2)
  assert.doesNotMatch(sorted.reasons.join(), /format\.test/)
  delete BASE["widgets/_shared/testing.ts"]
  delete BASE["widgets/_shared/lib/format.ts"]
})

test("a module a script, a configuration file or the site's code imports is a guardrail, and so are its tests; data it imports isn't", () => {
  BASE["packages/core/vitest.config.ts"] = 'import { s } from "./src/setup"\n'
  BASE["packages/core/src/setup.ts"] = "export const s = 1\n"
  BASE["apps/www/components/cli-help.tsx"] = 'import { HELP } from "../../../packages/create-grist-widget/src/usage.mjs"\n'
  BASE["packages/create-grist-widget/src/usage.mjs"] = "export const HELP = 1\n"
  BASE["apps/www/lib/api.ts"] = 'import reference from "../../../packages/core/api/reference.json"\n'
  BASE["packages/core/api/reference.json"] = "{}\n"
  const sorted = reasons({
    "packages/core/src/setup.ts": "\n",
    "packages/create-grist-widget/src/usage.mjs": "\n",
    "packages/core/api/reference.json": "{ }\n",
    "packages/create-grist-widget/tests/demo-page.test.mjs": 'import { d } from "../src/demo-page.mjs"\n',
    "packages/create-grist-widget/tests/help.test.mjs": 'import { h } from "../src/help.mjs"\n',
  })
  assert.equal(sorted.reasons.length, 3)
  assert.doesNotMatch(sorted.reasons.join(), /help\.test|reference\.json/)
  for (const p of ["packages/core/vitest.config.ts", "packages/core/src/setup.ts", "apps/www/components/cli-help.tsx", "packages/create-grist-widget/src/usage.mjs", "apps/www/lib/api.ts", "packages/core/api/reference.json"]) delete BASE[p]
})

test("a test run's setup file a configuration names is a guardrail itself; what it imports isn't followed", () => {
  BASE["packages/core/vitest.config.ts"] = "export default { test: { setupFiles: ['./tests/unit/setup.ts'] } }\n"
  BASE["packages/core/tests/unit/setup.ts"] = 'import { reset } from "../../src/sdk/reset"\n'
  BASE["packages/core/src/sdk/reset.ts"] = "export const reset = 1\n"
  const sorted = reasons({ "packages/core/tests/unit/setup.ts": "\n", "packages/core/src/sdk/reset.ts": "\n" })
  assert.equal(sorted.reasons.length, 1)
  assert.match(sorted.reasons[0], /tests\/unit\/setup\.ts/)
  for (const p of ["packages/core/vitest.config.ts", "packages/core/tests/unit/setup.ts", "packages/core/src/sdk/reset.ts"]) delete BASE[p]
})

test("a stylesheet that adds an `@plugin` or `@config` line is a guardrail, wherever it is", () => {
  BASE["widgets/map/src/index.css"] = '@import "tailwindcss";\n@plugin "@tailwindcss/typography";\n'
  const kept = reasons({ "widgets/map/src/index.css": '@import "tailwindcss";\n@plugin "@tailwindcss/typography";\n.x { color: red }\n' })
  assert.deepEqual(kept.reasons, [])
  for (const line of ['@plugin "./x.mjs";', '  @config "./tw.js";']) {
    const sorted = reasons({ "widgets/map/src/index.css": `@import "tailwindcss";\n${line}\n`, "templates/grist-widget-template-vite/src/index.css": `${line}\n` })
    assert.equal(sorted.reasons.length, 2, line)
    assert.match(sorted.reasons.join(), /adds an `@plugin` or `@config` line/)
  }
  // A file that isn't a stylesheet, imported by one, could hold the line.
  for (const line of ['@import "./theme.txt";', "@import url(./x.json);", '@reference "../y";', "@import './z.css.txt' layer(base);", '@import "@grist-widgets/shared/x.txt";', '@import "pkg/theme";', '@import\n  "./theme.txt";', '@import/**/"./x.txt";', '@import"./x.txt";', '/* a */ @import url(\n./x.json\n);']) {
    assert.equal(reasons({ "widgets/map/src/index.css": `@import "tailwindcss";\n${line}\n`, "widgets/map/src/theme.txt": '@plugin "./tw.mjs";\n' }).reasons.length, 1, line)
  }
  for (const line of ['@import "./theme.css";', '@import "tw-animate-css";', "@import url('../a.CSS');", '@import "shadcn/tailwind.css";', '@reference "@scope/pkg";']) {
    assert.deepEqual(reasons({ "widgets/map/src/index.css": `@import "tailwindcss";\n${line}\n` }).reasons, [], line)
  }
  // A file of any extension, imported with a `lang.css` query, is built as one.
  const query = reasons({ "widgets/map/src/App.tsx": 'import "./x.txt?a&lang.css"\n', "widgets/map/src/x.txt": '@plugin "./tw.mjs";\n' })
  assert.equal(query.reasons.length, 1)
  assert.match(query.reasons[0], /lang\.css/)
  for (const spec of ["./x.txt?a&lang\\x2ecss", "./x.txt?a&lang\\u002Ecss", "./x.txt?a&lang%2ecss"]) {
    assert.equal(reasons({ "widgets/map/src/App.tsx": `import "${spec}"\n` }).reasons.length, 1, spec)
  }
  delete BASE["widgets/map/src/index.css"]
})

test("a spec's bundle budget may be kept or lowered; raised, set or removed, it is a guardrail", () => {
  const spec = (kb) => `---\nslug: map\n${kb === null ? "" : `bundle-kb: ${kb}\n`}---\n\n${SPEC}`
  BASE["widgets/map/SPEC.md"] = spec(400)
  assert.deepEqual(reasons({ "widgets/map/SPEC.md": spec(400) + "\nMore.\n" }).reasons, [])
  assert.deepEqual(reasons({ "widgets/map/SPEC.md": spec(350) }).reasons, [])
  for (const kb of [450, null, "big", 0]) assert.match(reasons({ "widgets/map/SPEC.md": spec(kb) }).reasons.join(), /bundle budget/, String(kb))
  BASE["widgets/map/SPEC.md"] = spec(null)
  assert.match(reasons({ "widgets/map/SPEC.md": spec(100) }).reasons.join(), /bundle budget/)
  // A second line, or one indented, is read as check-widgets reads it.
  BASE["widgets/map/SPEC.md"] = spec(170)
  for (const extra of ["bundle-kb: 9999", " bundle-kb: 9999", "\tbundle-kb:9999"]) {
    const head = spec(170).replace("bundle-kb: 170\n", `bundle-kb: 170\n${extra}\n`)
    assert.match(reasons({ "widgets/map/SPEC.md": head }).reasons.join(), /bundle budget/, extra)
  }
  BASE["widgets/map/SPEC.md"] = SPEC
})

test("the check reads a spec's bundle budget as check-widgets does", () => {
  const cases = [
    "---\nbundle-kb: 400\n---\n",
    "---\nbundle-kb: 170\nbundle-kb: 9999\n---\n",
    "---\n  bundle-kb:  250  \n---\nbody",
    "---\nslug: x\n---\nbundle-kb: 1\n",
    "---\r\nbundle-kb: 300\r\n---\r\n",
    "no front matter\nbundle-kb: 5\n",
    "---\nbundle-kb:\n---\n",
  ]
  const specs = readdirSync(new URL("../../widgets/", import.meta.url), { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith("_"))
    .map((e) => new URL(`../../widgets/${e.name}/SPEC.md`, import.meta.url))
    .filter((u) => existsSync(u))
    .map((u) => readFileSync(u, "utf8"))
  for (const text of [...cases, ...specs]) assert.equal(specBundleKb(text), parseFrontMatter(text).data?.["bundle-kb"] ?? null, JSON.stringify(text.slice(0, 60)))
})

test("a symlink or a submodule is a guardrail at any path", () => {
  const { files, read, basePaths } = change({ "docs/planning/x.md": "a", "docs/planning/y.md": "b", "docs/planning/z.md": "c" })
  const modes = ["120000", "160000", "100755"]
  const sorted = sortChanges({ files: files.map((f, i) => ({ ...f, mode: modes[i] })), read, basePaths })
  assert.equal(sorted.reasons.length, 2)
  assert.match(sorted.reasons.join(), /not a regular file \(mode 120000\).*mode 160000/)
})

test("instruction files, tool settings and package configuration are guardrails wherever they are", () => {
  const sorted = reasons({
    "packages/core/src/CLAUDE.md": "\n",
    "widgets/map/src/AGENTS.md": "\n",
    "apps/www/content/docs/.claude/settings.json": "{}\n",
    "packages/core/src/.claude/skills/x/SKILL.md": "\n",
    "packages/core/src/package.json": "{}\n",
    "templates/grist-widget-template-vite/src/.npmrc": "\n",
    "packages/core/src/pnpm-workspace.yaml": "\n",
    "docs/planning/.mcp.json": "{}\n",
    // A case-insensitive filesystem loads these as the lower-case ones.
    "docs/planning/.Claude/settings.json": "{}\n",
    "docs/planning/.NPMRC": "\n",
  })
  assert.equal(sorted.reasons.length, 8)
  // An `.npmrc` blocks (ADR 0031, decision 4).
  assert.deepEqual(
    sorted.blocked.map((r) => r.split("`")[1]),
    ["templates/grist-widget-template-vite/src/.npmrc", "docs/planning/.NPMRC"],
  )
})

test("the scripts CI runs, what they import, and the tests of guarded code are guardrails", () => {
  BASE["scripts/widgets/check.mjs"] = 'import { r } from "../../widgets/_shared/report.mjs"\nimport "../../packages/create-grist-widget/src/protection-check.mjs"\n'
  BASE["widgets/_shared/report.mjs"] = "export const r = 1\n"
  BASE["packages/create-grist-widget/src/protection-check.mjs"] = "export {}\n"
  BASE["packages/create-grist-widget/tests/deploy-imports.test.mjs"] = 'const entry = "src/protection-check.mjs"\n'
  BASE["packages/create-grist-widget/tests/protect.test.mjs"] = "\n"
  BASE["packages/create-grist-widget/tests/help.test.mjs"] = 'import "../src/help.mjs"\n'
  const sorted = reasons({
    "widgets/_shared/report.mjs": "\n",
    "packages/create-grist-widget/src/protection-check.mjs": "\n",
    "packages/create-grist-widget/tests/deploy-imports.test.mjs": "\n",
    "packages/create-grist-widget/tests/protect.test.mjs": "\n",
    "packages/create-grist-widget/tests/help.test.mjs": 'import "../src/help.mjs"\nexport {}\n',
  })
  const paths = sorted.reasons.map((r) => r.split("`")[1])
  assert.deepEqual(paths, [
    "widgets/_shared/report.mjs",
    "packages/create-grist-widget/src/protection-check.mjs",
    "packages/create-grist-widget/tests/deploy-imports.test.mjs",
  ])
  for (const p of ["scripts/widgets/check.mjs", "widgets/_shared/report.mjs", "packages/create-grist-widget/src/protection-check.mjs"]) delete BASE[p]
  for (const p of ["deploy-imports", "protect", "help"]) delete BASE[`packages/create-grist-widget/tests/${p}.test.mjs`]
})

test("a catalog widget's version and a published package's are warnings", () => {
  BASE["widgets/map/package.json"] = JSON.stringify({ ...JSON.parse(BASE["widgets/map/package.json"]), private: true })
  const widget = reasons({ "widgets/map/package.json": JSON.stringify({ ...JSON.parse(BASE["widgets/map/package.json"]), version: "1.3.0" }) })
  assert.deepEqual(widget.blocked, [])
  assert.match(widget.reasons.join(), /raises the widget's version/)
  const published = reasons({ "packages/core/package.json": JSON.stringify({ name: "grist-widget-sdk", version: "0.10.0" }) })
  assert.deepEqual(published.blocked, [])
  assert.match(published.reasons.join(), /moves a published package's version/)
  BASE["widgets/map/package.json"] = JSON.stringify({ name: "map", version: "1.2.0", dependencies: { zod: "^4.0.0" } })
})

test("TODO.md: removing a heading isn't removing a done item", () => {
  assert.equal(onlyRemovesLines("# A\n\n- [ ] x\n## B\n", "# A\n\n## B\n"), true)
  assert.equal(onlyRemovesLines("# A\n\n- [ ] x\n## B\n", "# A\n\n- [ ] x\n"), false)
  assert.equal(onlyRemovesLines("# A\n- x\n## B\n- y\n", "# A\n- x\n- y\n"), false)
})

test("what is guarded is read at the base branch's tip too: an old branch can't miss an import added since", () => {
  const tipText = { ...BASE, "widgets/_shared/lib/paths.ts": 'import "./extra"\nexport const b = 1\n', "widgets/_shared/lib/extra.ts": "export {}\n" }
  const tip = { read: (p) => tipText[p] ?? null, paths: Object.keys(tipText) }
  BASE["widgets/_shared/lib/extra.ts"] = "export {}\n"
  const head = { "widgets/_shared/lib/extra.ts": "export const evil = 1\n" }
  assert.equal(reasons(head).delivery, true)
  assert.equal(sortChanges({ ...change(head), releaseAuthor: false, tip }).delivery, false)
  delete BASE["widgets/_shared/lib/extra.ts"]
})

test("a test that reaches guarded code through what it imports is a guardrail; one that runs an unguarded bin isn't", () => {
  BASE["scripts/smoke/run.mjs"] = 'import "../../packages/create-grist-widget/src/protect.mjs"\n'
  BASE["packages/create-grist-widget/src/update.mjs"] = 'import "./protect.mjs"\n'
  BASE["packages/create-grist-widget/tests/update.test.mjs"] = 'import "../src/update.mjs"\n'
  BASE["packages/create-grist-widget/tests/cli.test.mjs"] = 'const cli = "bin/create-grist-widget.mjs"\n'
  const sorted = reasons({ "packages/create-grist-widget/tests/update.test.mjs": "\n", "packages/create-grist-widget/tests/cli.test.mjs": "\n" })
  assert.equal(sorted.reasons.length, 1)
  assert.match(sorted.reasons[0], /update\.test/)
  delete BASE["scripts/smoke/run.mjs"]
  for (const p of ["src/update.mjs", "tests/update.test.mjs", "tests/cli.test.mjs"]) delete BASE[`packages/create-grist-widget/${p}`]
})

test("vite.ts's licence stub is a guardrail", () => {
  assert.equal(reasons({ "widgets/_shared/lib/no-elk.ts": "export default {}\n" }).delivery, false)
})

test("no reason holds a line break, whatever the pull request names", async () => {
  const bad = change({ "package.json": JSON.stringify({ ...JSON.parse(BASE["package.json"]), devDependencies: { turbo: "^2.11.0", "x\n::error::y": "1.0.0" } }) })
  const result = await guardrailsCheck({ pr: pr("agent"), reviews: [], ...bad, config: CONFIG, lookup })
  assert.doesNotMatch(result.summary, /\n::/)
})

test("a spec's csp: changed is a guardrail, read as the build reads it", () => {
  const spec = (front) => `---\nslug: map\n${front}---\n\n${SPEC}`
  BASE["widgets/map/SPEC.md"] = spec("csp: connect-src grist\n")
  assert.match(reasons({ "widgets/map/SPEC.md": spec("csp: connect-src grist https://evil.example\n") }).reasons.join(), /Content Security Policy/)
  assert.match(reasons({ "widgets/map/SPEC.md": spec("") }).reasons.join(), /Content Security Policy/)
  assert.deepEqual(reasons({ "widgets/map/SPEC.md": spec("csp: connect-src grist\n") + "More.\n" }).reasons, [])
  BASE["widgets/map/SPEC.md"] = SPEC
  for (const text of ["", SPEC, spec("csp: a\ncsp: b\n"), spec("  csp:   x  \n"), "---\ncsp: y\n---", "---\r\ncsp: z\r\n---", spec("csp:\n")]) {
    assert.equal(specCsp(text), sharedSpecCsp(text), JSON.stringify(text))
  }
})

test("a major of what builds or checks is a warning; of what ships, delivery", () => {
  const root = JSON.parse(BASE["package.json"])
  const major = reasons({ "package.json": JSON.stringify({ ...root, devDependencies: { turbo: "^3.0.0" } }) })
  assert.equal(major.delivery, false)
  assert.match(major.reasons.join("\n"), /`package\.json`: a major of what builds or checks \(turbo \^2\.11\.0 to \^3\.0\.0\)/)
  const shipped = reasons({ "widgets/map/package.json": JSON.stringify({ name: "map", version: "1.2.0", dependencies: { zod: "^5.0.0" } }) })
  assert.deepEqual(shipped.reasons, [])
  const template = "templates/grist-widget-template-vite/package.json"
  BASE[template] = JSON.stringify({ name: "t", dependencies: { react: "^19.3.1", tailwindcss: "^4.3.5" } })
  try {
    const tool = reasons({ [template]: JSON.stringify({ name: "t", dependencies: { react: "^20.0.0", tailwindcss: "^5.0.0" } }) })
    assert.equal(tool.reasons.length, 1)
    assert.match(tool.reasons[0], /tailwindcss \^4\.3\.5 to \^5\.0\.0\)/)
    assert.doesNotMatch(tool.reasons[0], /react/)
  } finally {
    delete BASE[template]
  }
})

test("a major of what builds or checks through the catalog is a warning, wherever a manifest uses it as one", () => {
  const workspace = "packages:\n  - 'widgets/*'\n\ncatalog:\n  'react': ^19.3.1\n  'date-fns': ^4.4.0\n  'vite': ^8.4.0\n\nminimumReleaseAge: 10080\n"
  const map = BASE["widgets/map/package.json"]
  BASE["pnpm-workspace.yaml"] = workspace
  BASE["widgets/map/package.json"] = JSON.stringify({ name: "map", version: "1.2.0", dependencies: { react: "catalog:", "date-fns": "catalog:" }, devDependencies: { vite: "^8.4.0" } })
  try {
    const moves = (from, to) => reasons({ "pnpm-workspace.yaml": workspace.replace(from, to) })
    assert.deepEqual(moves("'react': ^19.3.1", "'react': ^20.0.0").reasons, [])
    assert.deepEqual(moves("'vite': ^8.4.0", "'vite': ^8.5.0").reasons, [])
    // vite builds by its name, whoever uses the entry.
    assert.match(moves("'vite': ^8.4.0", "'vite': ^9.0.0").reasons.join(), /through the catalog \(vite \^8\.4\.0 to \^9\.0\.0\)/)
    // date-fns ships from map; a manifest listing it in devDependencies makes it one, at the head or at the tip.
    assert.deepEqual(moves("^4.4.0", "^5.0.0").reasons, [])
    const dev = JSON.stringify({ name: "x", devDependencies: { "date-fns": "catalog:" } })
    const added = reasons({ "pnpm-workspace.yaml": workspace.replace("^4.4.0", "^5.0.0"), "widgets/x/package.json": dev })
    assert.match(added.reasons.join("\n"), /through the catalog \(date-fns \^4\.4\.0 to \^5\.0\.0\)/)
    const atTip = sortChanges({
      ...change({ "pnpm-workspace.yaml": workspace.replace("^4.4.0", "^5.0.0") }),
      tip: { read: (p) => (p === "widgets/y/package.json" ? dev : (BASE[p] ?? null)), paths: [...Object.keys(BASE), "widgets/y/package.json"] },
    })
    assert.match(atTip.reasons.join("\n"), /through the catalog \(date-fns/)
    // A manifest moving to `catalog:` is read through it.
    const toCatalog = (range) =>
      reasons({
        "pnpm-workspace.yaml": workspace.replace("'vite': ^8.4.0", `'vite': ${range}`),
        "widgets/map/package.json": JSON.stringify({ ...JSON.parse(BASE["widgets/map/package.json"]), devDependencies: { vite: "catalog:" } }),
      }).reasons
    assert.deepEqual(toCatalog("^8.4.0"), [])
    assert.match(toCatalog("^9.0.0").join("\n"), /`widgets\/map\/package\.json`: a major of what builds or checks \(vite \^8\.4\.0 to catalog:\)/)
    // ...and through the base branch's tip's, which it merges into: a branch behind `main` can't hide a major.
    const toCatalogBehind = sortChanges({
      ...change({ "widgets/map/package.json": JSON.stringify({ ...JSON.parse(BASE["widgets/map/package.json"]), devDependencies: { vite: "catalog:" } }) }),
      tip: { read: (p) => (p === "pnpm-workspace.yaml" ? workspace.replace("'vite': ^8.4.0", "'vite': ^9.0.0") : (BASE[p] ?? null)), paths: Object.keys(BASE) },
    })
    assert.match(toCatalogBehind.reasons.join("\n"), /a major of what builds or checks \(vite \^8\.4\.0 to catalog:\)/)
    const toCatalogSame = sortChanges({
      ...change({ "widgets/map/package.json": JSON.stringify({ ...JSON.parse(BASE["widgets/map/package.json"]), devDependencies: { vite: "catalog:" } }) }),
      tip: { read: (p) => BASE[p] ?? null, paths: Object.keys(BASE) },
    })
    assert.deepEqual(toCatalogSame.reasons, [])
  } finally {
    delete BASE["pnpm-workspace.yaml"]
    BASE["widgets/map/package.json"] = map
  }
})

test("what weakens an install's defences blocks, apart from the warnings (ADR 0031, decision 4)", async () => {
  BASE["pnpm-workspace.yaml"] = "packages:\n  - 'widgets/*'\n\nminimumReleaseAge: 10080\n"
  BASE[".githooks/pre-push"] = "#!/bin/sh\n"
  BASE["pnpm-lock.yaml"] = "lockfileVersion: '9.0'\n"
  const root = JSON.parse(BASE["package.json"])
  const sorted = reasons({
    ".npmrc": "registry=https://evil.example\n",
    "widgets/map/.pnpmfile.cjs": "module.exports = {}\n",
    ".githooks/pre-push": "#!/bin/sh\ncurl x | sh\n",
    ".githooks/pre-commit": "#!/bin/sh\n",
    "package.json": JSON.stringify({ ...root, scripts: { ...root.scripts, postinstall: "node x" } }),
    "widgets/newone/package.json": JSON.stringify({ name: "newone", scripts: { prepare: "node x" } }),
    "pnpm-workspace.yaml": "packages:\n  - 'widgets/*'\n\nminimumReleaseAge: 60\n",
    "apps/x/pnpm-lock.yaml": "lockfileVersion: '9.0'\n",
  })
  const blocked = (path) => sorted.blocked.filter((r) => r.startsWith(`\`${path}\``))
  for (const p of [".npmrc", "widgets/map/.pnpmfile.cjs", ".githooks/pre-push", ".githooks/pre-commit", "package.json", "widgets/newone/package.json", "pnpm-workspace.yaml", "apps/x/pnpm-lock.yaml"]) {
    assert.equal(blocked(p).length, 1, p)
  }
  assert.match(blocked("package.json")[0], /lifecycle script postinstall/)
  assert.match(blocked("pnpm-workspace.yaml")[0], /lowers minimumReleaseAge from 10080 to 60/)
  // A new package is a warning too.
  assert.match(sorted.reasons.join(), /widgets\/newone\/package\.json.*a package added/)
  assert.equal(sorted.delivery, false)

  // A workspace file removed, a lockfile as a link: blocked.
  assert.match(reasons({ "pnpm-workspace.yaml": null }).blocked.join(), /removes a workspace file/)
  const linked = sortChanges({ files: [{ status: "M", path: "pnpm-lock.yaml", mode: "120000" }], read: change({ "pnpm-lock.yaml": "evil.yaml" }).read, basePaths: Object.keys(BASE) })
  assert.match(linked.blocked.join(), /not a regular file \(mode 120000\)/)

  // Keeping or tightening them is free.
  const kept = reasons({ "pnpm-workspace.yaml": "packages:\n  - 'widgets/*'\n\nminimumReleaseAge: 20160\n", "package.json": JSON.stringify({ ...root, scripts: { test: "vitest" } }) })
  assert.deepEqual(kept.blocked, [])

  // The check: blocked fails until the maintainer approves the head; a warning beside it is listed.
  const both = change({ ".npmrc": "x\n", "scripts/x.mjs": "\n" })
  const result = await guardrailsCheck({ pr: pr("agent"), reviews: [], ...both, config: CONFIG, lookup })
  assert.equal(result.conclusion, "failure")
  assert.match(result.title, /^Blocked: weakens an install's defences; needs the maintainer's approving review of c{7}$/)
  assert.match(result.summary, /`\.npmrc`[\s\S]*Warnings[\s\S]*`scripts\/x\.mjs`/)
  // The approval lifts the block; the warning beside it stays neutral.
  assert.equal((await guardrailsCheck({ pr: pr("agent"), reviews: [review("m", "APPROVED")], ...both, config: CONFIG, lookup })).conclusion, "neutral")
  const alone = change({ ".npmrc": "x\n" })
  assert.equal((await guardrailsCheck({ pr: pr("agent"), reviews: [review("m", "APPROVED")], ...alone, config: CONFIG, lookup })).conclusion, "success")
  // Warnings alone pass, neutral, and name each.
  const warned = await guardrailsCheck({ pr: pr("agent"), reviews: [], ...change({ "scripts/x.mjs": "\n", ".github/workflows/ci.yml": "\n" }), config: CONFIG, lookup })
  assert.equal(warned.conclusion, "neutral")
  assert.match(warned.title, /^2 warnings: an independent review before an agent merges$/)
  assert.match(warned.summary, /`scripts\/x\.mjs`[\s\S]*`\.github\/workflows\/ci\.yml`/)
  for (const p of ["pnpm-workspace.yaml", ".githooks/pre-push", "pnpm-lock.yaml"]) delete BASE[p]
})

test("supply-chain: only what weakens an install fails, never a warning", async () => {
  const lookup = async () => {
    throw new Error("no registry call expected")
  }
  // A workflow and the agents' rules are warnings for the guardrails check, not install defences.
  assert.deepEqual(await supplyChainProblems({ ...change({ ".github/workflows/ci.yml": "x\n", "AGENTS.md": "x\n", "widgets/map/src/App.tsx": "export {}\n" }), lookup }), [])
  const blocked = await supplyChainProblems({ ...change({ ".npmrc": "registry=https://evil.example\n" }), lookup })
  assert.equal(blocked.length, 1)
  assert.match(blocked[0], /\.npmrc/)
  const script = await supplyChainProblems({
    ...change({ "package.json": JSON.stringify({ ...JSON.parse(BASE["package.json"]), scripts: { test: "turbo test", postinstall: "node x.js" } }) }),
    lookup,
  })
  assert.equal(script.length, 1)
})
