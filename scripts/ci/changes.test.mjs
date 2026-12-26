import assert from "node:assert/strict"
import { test } from "node:test"

import { readdirSync, readFileSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { batches, BATCH_SIZE, changedJobs, listSlugs, MAIN_ONLY, RULES, touchedWidgets } from "./changes.mjs"

const OUTPUTS = [...Object.keys(RULES), ...MAIN_ONLY]
const none = Object.fromEntries(OUTPUTS.map((k) => [k, false]))
const all = Object.fromEntries(OUTPUTS.map((k) => [k, true]))
const fast = Object.fromEntries(OUTPUTS.map((k) => [k, !MAIN_ONLY.includes(k)]))
/** A pull request's jobs. */
const pr = (files) => changedJobs(files, { pullRequest: true })

test("a push to main runs every job, the slow ones too", () => {
  assert.deepEqual(changedJobs(null), all)
  // Whatever the diff: main runs what pull requests leave out.
  for (const job of MAIN_ONLY) assert.equal(changedJobs(["README.md"])[job], true, job)
})

test("a pull request never runs the slow jobs, whatever it touches", () => {
  for (const files of [null, [".github/workflows/ci.yml"], ["packages/core/src/sdk/index.ts"], ["pnpm-lock.yaml"]]) {
    for (const job of MAIN_ONLY) assert.equal(pr(files)[job], false, `${files}: ${job}`)
  }
  assert.deepEqual(pr(null), fast)
})

test("docs-only changes run no job (the gate still passes)", () => {
  assert.deepEqual(pr(["docs/planning/x.md", "README.md", "docs/operations/testing.md"]), none)
})

test("a docs page compiles its snippets: the core job runs, with the site's lint", () => {
  assert.deepEqual(pr(["apps/www/content/docs/sdk/api/helpers.mdx"]), { ...none, core: true, lint: true })
  assert.equal(pr(["scripts/extract-doc-snippets.mjs"]).core, true)
})

test("an SDK change runs its tests and the catalog", () => {
  // The site too: its type tables read the SDK's source.
  assert.deepEqual(pr(["packages/core/src/sdk/index.ts"]), { ...none, core: true, lint: true, widgets: true })
})

test("a catalog widget's spec or package.json builds the site too: its catalog page reads them", () => {
  assert.deepEqual(pr(["widgets/map/SPEC.md"]), { ...none, lint: true, widgets: true })
  assert.deepEqual(pr(["widgets/map/package.json"]), { ...none, lint: true, widgets: true })
  assert.deepEqual(pr(["widgets/map/CHANGELOG.md"]), { ...none, lint: true, widgets: true })
  assert.equal(changedJobs(["scripts/widgets/catalog.mjs"]).lint, true)
  assert.equal(changedJobs(["scripts/widgets/check-widgets.mjs"]).lint, true)
})

test("a change to the lint rules lints all they apply to", () => {
  for (const file of ["oxlint.config.mts", "packages/create-grist-widget/src/oxlint.mjs", "packages/create-grist-widget/src/oxlint-rules.mjs"]) {
    assert.deepEqual(pr([file]), fast, file)
  }
})

test("everything the site reads from outside apps/www builds it: type tables and imports", () => {
  const root = fileURLToPath(new URL("../..", import.meta.url))
  const www = join(root, "apps/www")
  const files = (dir) =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      ["node_modules", ".next", "out", ".generated", ".source"].includes(e.name) ? [] : e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]
    )
  const read = []
  for (const file of files(www)) {
    const text = readFileSync(file, "utf8")
    // <AutoTypeTable path="../../packages/..."> resolves from apps/www; an import from its own file.
    if (file.endsWith(".mdx")) for (const [, p] of text.matchAll(/path="(\.\.\/[^"]+)"/g)) read.push(resolve(www, p))
    if (/\.(tsx?|mjs)$/.test(file)) for (const [, p] of text.matchAll(/from ["']((?:\.\.\/)+[^"']+)["']/g)) read.push(resolve(dirname(file), p))
  }
  const outside = [...new Set(read.map((p) => relative(root, p)).filter((p) => !p.startsWith("apps/www/")))]
  assert.ok(outside.length > 10, `found ${outside.length} files`)
  for (const file of outside) assert.equal(changedJobs([file]).lint, true, file)
})

test("a catalog widget's change runs the widgets job only, for that widget", () => {
  assert.deepEqual(pr(["widgets/kanban-board/src/app/App.tsx"]), { ...none, widgets: true })
  assert.deepEqual(touchedWidgets(["widgets/kanban-board/src/app/App.tsx", "widgets/map/SPEC.md"]), ["kanban-board", "map"])
})

test("what every widget builds on runs them all; widgets/ files outside a widget run none", () => {
  const slugs = listSlugs()
  assert.ok(slugs.length >= 16 && !slugs.includes("_shared"))
  for (const file of [
    "widgets/_shared/ui/button.tsx",
    "packages/core/src/sdk/index.ts",
    "pnpm-lock.yaml",
    "package.json",
    "scripts/widgets/check-widgets.mjs",
    "scripts/widgets/dist.mjs",
    "scripts/widgets/build.mjs",
    "scripts/ci/size-budget.mjs",
    "scripts/real-grist/e2e-grist.mjs",
    "packages/create-grist-widget/src/check.mjs",
    // The build _shared/vite.ts loads from the CLI.
    "packages/create-grist-widget/src/vite.mjs",
    "packages/create-grist-widget/src/vite.d.mts",
    "oxlint.config.mts",
    "packages/create-grist-widget/src/csp.mjs",
    "packages/create-grist-widget/src/plugin-api.mjs",
    "packages/create-grist-widget/src/saved.mjs",
    "packages/create-grist-widget/src/plugin-api/grist-plugin-api-0.1.6.js",
    ".github/workflows/ci.yml",
  ]) {
    assert.deepEqual(touchedWidgets([file]), slugs, file)
  }
  // The catalog's other scripts have their own tests, in the repo job.
  for (const file of ["scripts/widgets/release.mjs", "scripts/widgets/labels.mjs", "scripts/widgets/new-widget.mjs"]) {
    assert.deepEqual(touchedWidgets([file]), [], file)
  }
  assert.deepEqual(touchedWidgets(null), slugs)
  assert.deepEqual(touchedWidgets(["widgets/AGENTS.md"]), [])
  assert.equal(changedJobs(["widgets/AGENTS.md"]).widgets, false)
  // A folder named like a widget's prefix isn't that widget.
  assert.deepEqual(touchedWidgets(["widgets/mapper/x.ts"], ["map"]), [])
})

test("batches: as few as it takes, at most BATCH_SIZE each, balanced, nothing lost", () => {
  assert.deepEqual(batches([]), [])
  assert.deepEqual(batches(["a"]), [["a"]])
  for (const n of [1, 8, 9, 16, 17, 40]) {
    const list = Array.from({ length: n }, (_, i) => `w${i}`)
    const out = batches(list)
    assert.equal(out.length, Math.ceil(n / BATCH_SIZE), `${n}`)
    assert.ok(out.every((b) => b.length <= BATCH_SIZE))
    const sizes = out.map((b) => b.length)
    assert.ok(Math.max(...sizes) - Math.min(...sizes) <= 1, `${n}: ${sizes}`)
    assert.deepEqual(out.flat().sort(), [...list].sort())
  }
})

test("a workflow change or this script's runs every fast check; another CI script's, its tests only", () => {
  assert.deepEqual(pr([".github/workflows/release.yml"]), fast)
  assert.deepEqual(pr(["scripts/ci/changes.mjs"]), fast)
  // The repo job, which always runs, runs scripts/ci's tests.
  assert.deepEqual(pr(["scripts/ci/use-react-18.mjs"]), none)
  assert.deepEqual(pr(["scripts/ci/status.mjs"]), none)
})

test("a file rule matches that file only, not a prefix of it", () => {
  assert.equal(pr(["scripts/widgets/check-widgets.mjs.bak"]).widgets, false)
})

test("ci.yml: gate needs every job, and changes outputs every rule and main-only job", async () => {
  const { readFileSync } = await import("node:fs")
  const yml = readFileSync(new URL("../../.github/workflows/ci.yml", import.meta.url), "utf8")
  const jobs = [...yml.slice(yml.indexOf("\njobs:")).matchAll(/^ {2}([a-z][a-z0-9-]*):$/gm)].map((m) => m[1])
  const needs = /^ {4}needs: \[(.*)\]$/m.exec(yml.slice(yml.indexOf("\n  gate:")))[1].split(",").map((s) => s.trim())
  assert.deepEqual([...needs].sort(), jobs.filter((j) => j !== "gate").sort())
  for (const rule of OUTPUTS) {
    assert.match(yml, new RegExp(`^ {6}${rule}: \\$\\{\\{ steps\\.diff\\.outputs\\.${rule} \\}\\}$`, "m"))
    assert.match(yml, new RegExp(`needs\\.changes\\.outputs\\.${rule} == 'true'`))
  }
  // Each main commit keeps its own run: a third push mustn't cancel the second's.
  assert.match(yml, /^ {2}group: ci-\$\{\{ github\.event\.pull_request\.number \|\| github\.sha \}\}$/m)
  // A push runs every job; a pull request, its fast checks.
  assert.match(yml, /"\$EVENT" != "pull_request" ];[^\n]*\n.*\n +node scripts\/ci\/changes\.mjs --all < \/dev\/null/)
  assert.match(yml, /\| node scripts\/ci\/changes\.mjs --pull-request \|/)
})

test("a widgets/ folder that isn't a valid widget is listed, so its batch fails on it", async () => {
  const { mkdtempSync, mkdirSync, writeFileSync } = await import("node:fs")
  const { tmpdir } = await import("node:os")
  const { join } = await import("node:path")
  const dir = mkdtempSync(join(tmpdir(), "widgets-"))
  for (const name of ["ok", "My_Widget", "half-made", "_shared", ".cache"]) mkdirSync(join(dir, name))
  writeFileSync(join(dir, "ok", "package.json"), "{}")
  const slugs = listSlugs(dir)
  assert.deepEqual(slugs, ["My_Widget", "half-made", "ok"])
  assert.deepEqual(touchedWidgets(["widgets/half-made/SPEC.md"], slugs), ["half-made"])
  // A deleted widget's folder is gone: nothing left to check.
  assert.deepEqual(touchedWidgets(["widgets/removed/SPEC.md"], slugs), [])
})
