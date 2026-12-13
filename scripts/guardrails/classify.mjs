// ADR 0028, decision 3: what is delivery is listed; everything else is a
// guardrail. ADR 0031, decision 3: a guardrail is a warning, which an
// independent review reads before an agent merges, and the next
// publication's review reads again; only a weakened install defence
// (decision 4) blocks, until the maintainer's approving review of the head
// commit. A published package's `version` moves in the Version Packages
// pull request (its author is in .github/guardrails.json's releaseAuthors):
// anywhere else, it is a warning.
//
// The `guardrails` check runs this as the base branch's tip has it, on the
// pull request read as data: the paths it changes, and the base's and the
// head's text of each. It runs none of it. Node's built-ins only.

import { dirname, posix } from "node:path"

import {
  buildsOrChecks,
  catalogEntries,
  checkRegistry,
  DEPENDENCY_FIELDS,
  lockfileChange,
  manifestChange,
  manifestDefences,
  minimumReleaseAge,
  movesMajor,
  raisesVersion,
  resolveRange,
  workspaceChange,
  workspaceDefences,
} from "./deps.mjs"
import { criteria } from "./tests-check.mjs"

/**
 * widgets/_shared/'s files that build or check the catalog rather than ship
 * in it: vite.ts (and what it imports), testing.ts, the CSP, the plugin API,
 * shadcn's configuration, and _shared's own package, lint and TypeScript
 * configuration (stricter than ADR 0028's list, which names the first five:
 * these set how every widget is built and checked).
 */
const SHARED_GUARDED = [
  /^widgets\/_shared\/vite\.ts$/,
  /^widgets\/_shared\/testing\.ts$/,
  /^widgets\/_shared\/csp\.[^/]*$/,
  /^widgets\/_shared\/plugin-api[^/]*(\/.*)?$/,
  /^widgets\/_shared\/components\.json$/,
  /^widgets\/_shared\/package\.json$/,
  /^widgets\/_shared\/eslint\.config\.[^/]+$/,
  /^widgets\/_shared\/tsconfig[^/]*\.json$/,
  // vite.ts aliases elkjs to it by path, not by import (ADR 0015's licences).
  /^widgets\/_shared\/lib\/no-elk\.ts$/,
]

/**
 * ADR 0031, decision 4: the files whose every change weakens what protects
 * an install, or runs at one or at a commit, on the maintainer's machine,
 * the agents' and CI's: an `.npmrc` (the registry, scripts, trust), a
 * pnpmfile (code pnpm runs at every install), and the git hooks the root's
 * `prepare` installs. Always blocked; `.github/CODEOWNERS` gives them, and
 * nothing else, to the maintainer (codeowners.test.mjs).
 */
export const INSTALL_BLOCKED = [/(^|\/)\.npmrc(\/|$)/i, /(^|\/)\.pnpmfile\.[^/]*$/i, /^\.githooks\//]

/**
 * Paths that set what agents and tools do, wherever they are: instruction
 * files Claude Code loads (nested ones included), tool and editor settings,
 * package-manager configuration, and who reviews (CODEOWNERS). Always
 * guardrails (ADR 0012).
 */
const ANYWHERE_GUARDED = [
  /(^|\/)(AGENTS|CLAUDE)(\.local)?\.md$/i,
  /(^|\/)\.(claude|github|githooks|husky|vscode|devcontainer)\//i,
  /(^|\/)\.mcp\.json$/i,
  // Who reviews: GitHub reads CODEOWNERS from .github/, the root or docs/.
  /(^|\/)CODEOWNERS$/i,
  /(^|\/)\.(npmrc|yarnrc(\.yml)?|pnpmfile\.cjs|gitattributes|gitmodules|nvmrc|node-version)$/i,
  // What configures a build, a lint, a type check or a test run: the tools
  // look it up from the files' own directory, so a new one in a delivery
  // folder (a widget's src/, _shared/) would reconfigure them (ADR 0030).
  /(^|\/)[^/]+\.config\.[^/]+$/i,
  /(^|\/)tsconfig[^/]*\.json$/i,
  // A package resolves from the importing file's directory upward: one
  // tracked there would stand in for the installed one.
  /(^|\/)node_modules\//i,
  /(^|\/)vitest\.(workspace|projects)\.[^/]+$/i,
]

/**
 * The roots of the guarded import closure: what builds, checks, packs or
 * deploys, in CI, in a release or in the site's build (which also places the
 * released widgets): the catalog's build, every script, the packages' own
 * scripts, every `*.config.*` file, and the site's code, which that build
 * runs. What they import is a guardrail too, wherever it is (ADR 0030): an
 * npm-facing module a script runs is the process's, not only the package's.
 * Imports are read as written: a module a shell script runs by its path, or
 * an import built with `join`, isn't followed (`guardrails.md`).
 */
export const closureRoots = (basePaths) => [
  "widgets/_shared/vite.ts",
  ...basePaths.filter((p) => /\.(m?js|cjs|tsx?|mts)$/.test(p) && SHARED_GUARDED.some((re) => re.test(p))),
  ...basePaths.filter((p) => /^(packages\/[^/]+\/)?scripts\/.+\.(m?js|cjs|ts|mts)$/.test(p)),
  ...basePaths.filter((p) => /(^|\/)[^/]+\.config\.(m?js|cjs|ts|mts)$/.test(p)),
  ...basePaths.filter((p) => /^apps\/www\/(app|components|lib)\/.+\.(m?js|cjs|tsx?|mts)$/.test(p)),
]

/**
 * Whether a package's test (or a `widgets/_shared/*.test.*`) tests guarded
 * code: what it imports reaches a guarded module, it names one by its path
 * in the package (as deploy-imports.test.mjs does) or runs a guarded
 * `bin/`, or it is named after one. `read` gives the base's text of what it
 * imports.
 */
export function testsGuarded(path, texts, guarded, read = () => null) {
  const m = /^(packages\/[^/]+)\/tests\/(.+)$/.exec(path) ?? /^(widgets\/_shared)\/(.+\.test\.[^/]+)$/.exec(path)
  if (!m) return false
  const pkg = m[1]
  const mine = [...guarded].filter((g) => g.startsWith(`${pkg}/`)).map((g) => g.slice(pkg.length + 1))
  const stem = (p) => p.split("/").at(-1).replace(/(\.test)?\.[^.]+$/, "")
  const stems = new Set(mine.map(stem))
  if (stems.has(stem(m[2]))) return true
  for (const text of texts) {
    if (text === null) continue
    if (mine.some((rel) => text.includes(rel)) || (mine.some((rel) => rel.startsWith("bin/")) && /\bbin\//.test(text))) return true
    for (const spec of relativeImports(text)) {
      const target = posix.normalize(posix.join(dirname(path), spec))
      const files = ["", ".ts", ".tsx", ".mts", ".mjs", ".js"].map((x) => target + x)
      if (files.some((f) => guarded.has(f))) return true
      const found = files.find((f) => read(f) !== null)
      if (found && [...importClosure([found], read)].some((f) => guarded.has(f))) return true
    }
  }
  return false
}

/** The relative imports of a module's source (remembered: the tests ask for the same sources many times). */
const importsSeen = new Map()
export function relativeImports(source) {
  const text = source ?? ""
  if (!importsSeen.has(text)) {
    importsSeen.set(text, [...text.matchAll(/(?:\bfrom\s*|^\s*import\s*|\bimport\s*\(\s*|\brequire\s*\(\s*)["'](\.{1,2}\/[^"']+)["']/gm)].map((m) => m[1]))
  }
  return [...importsSeen.get(text)]
}

/**
 * The modules a configuration file names by a relative path in a string
 * rather than importing them: a test run's `setupFiles` or `globalSetup`,
 * a plugin given by its path. They run with what the file configures.
 */
export const configReferences = (source) =>
  [...(source ?? "").matchAll(/["'`](\.{1,2}\/[^"'`\s]+\.(?:m?js|cjs|tsx?|mts|jsx))["'`]/g)].map((m) => m[1])

/**
 * A spec's JavaScript budget as its front matter sets it (`bundle-kb:`), or
 * null: check-widgets' `--sizes` limit, so a raise weakens a check.
 */
export function specBundleKb(specText) {
  // Read as check-widgets' parseFrontMatter reads it (classify.test.mjs
  // holds them equal): lines trimmed, the last occurrence wins.
  const front = /^---\n([\s\S]*?)\n---\n?/.exec(specText ?? "")
  if (!front) return null
  let value = null
  for (const line of front[1].split("\n")) {
    const kv = /^([\w-]+):\s*(.*)$/.exec(line.trim())
    if (kv && kv[1] === "bundle-kb") value = kv[2].trim()
  }
  return value
}

/** Whether a spec's budget is anything but kept or lowered to a positive number. */
export function raisesBundleKb(base, head) {
  const [before, after] = [specBundleKb(base), specBundleKb(head)]
  if (before === after) return false
  const [b, a] = [Number(before), Number(after)]
  return !(before !== null && after !== null && Number.isFinite(a) && a > 0 && a < b)
}

/**
 * Whether a stylesheet's head adds an `@plugin` or `@config` line its base
 * didn't have: Tailwind loads and runs that module when it builds the
 * stylesheet, in CI and in the site's build, so it is a guardrail's code
 * wherever the stylesheet is. So is an `@import` or `@reference` of a file
 * that isn't a stylesheet (`./theme.txt`, `@scope/pkg/x.txt`), which
 * Tailwind reads as CSS and which the check wouldn't read as one: a `.css`
 * file, read on its own, and a package by its bare name (`"tailwindcss"`,
 * its stylesheet export) stay delivery.
 */
const IMPORTS = /@(?:import|reference)\s*(?:url\(\s*)?["']?([^"')\s;]+)/
const BARE_PACKAGE = /^(@[\w.-]+\/)?[\w.-]+$/
export function cssRunsCode(base, head) {
  const runs = (l) => /@(plugin|config)\b/.test(l) || ((m) => m !== null && !/\.css$/i.test(m[1]) && !BARE_PACKAGE.test(m[1]))(IMPORTS.exec(l))
  // Read by statement, not by line: an at-rule may span lines or hold a
  // comment (`@import\n  "./theme.txt";`, `@import/**/"./x.txt"`).
  const statements = (text) =>
    (text ?? "")
      .replace(/\/\*[\s\S]*?\*\//g, " ")
      .split(/[;{}]/)
      .map((s) => s.replace(/\s+/g, " ").trim())
      .join("\n")
  return addsLine(statements(base), statements(head), runs)
}

/** Whether `head` holds a line, trimmed, that `test` accepts and `base` doesn't hold. */
function addsLine(base, head, test) {
  const lines = (text) => new Set((text ?? "").split("\n").map((l) => l.trim()).filter(test))
  const before = lines(base)
  return [...lines(head)].some((l) => !before.has(l))
}

/**
 * Whether a file adds a line naming a `lang.css` query (`import
 * "./x.txt?a&lang.css"`): Vite and Tailwind then build that file as a
 * stylesheet, whatever its extension, and run its `@plugin` lines.
 */
export const addsCssQuery = (base, head) => addsLine(base, head, (l) => /lang(?:\.|\\x2e|\\u002e|\\u\{0*2e\}|%2e)css/i.test(l))

/**
 * Every module `roots` import, themselves included, following relative
 * imports through `read` (the base's text). An import is tried as written,
 * then with the usual extensions. Data a module imports (JSON, CSS) isn't
 * code that runs, and isn't in it: `packages/core/api/reference.json`, which
 * the site renders, stays the SDK's.
 */
export function importClosure(roots, read) {
  const seen = new Set()
  const named = new Set()
  const queue = [...roots]
  while (queue.length) {
    const file = queue.shift()
    if (seen.has(file)) continue
    const text = read(file)
    if (text === null || !/\.(m?js|cjs|tsx?|mts|jsx)$/.test(file)) continue
    seen.add(file)
    for (const spec of relativeImports(text)) {
      const target = posix.normalize(posix.join(dirname(file), spec))
      const found = ["", ".ts", ".tsx", ".mts", ".mjs", ".js", "/index.ts", "/index.mjs"].map((x) => target + x).find((p) => read(p) !== null)
      if (found) queue.push(found)
    }
    // A module a configuration file names by its path (a test run's setup
    // file) is guarded itself, not followed: what it imports is the code
    // under test (the SDK's own modules).
    if (/(^|\/)[^/]+\.config\.[^/]+$/.test(file)) {
      for (const spec of configReferences(text)) {
        const target = posix.normalize(posix.join(dirname(file), spec))
        if (read(target) !== null) named.add(target)
      }
    }
  }
  // Added at the end: a module also imported (`"./helper.ts"`) is
  // followed like any other.
  return new Set([...seen, ...named])
}

/**
 * Whether `head` is the upkeep log `base` with runs' lines added (ADR 0030,
 * amended): whole top-level items, each starting with its date
 * (`- 2026-12-12: `), above the log's first item, latest first, and
 * nothing else changed.
 */
export function onlyAddsRunLines(base, head) {
  if (!onlyRemovesLines(head, base)) return false
  const a = base.split("\n")
  const b = head.split("\n")
  const first = a.findIndex((line) => /^(?:[-*+]|\d+[.)])\s/.test(line))
  if (first === -1) return false
  const before = a.slice(0, first)
  const after = a.slice(first)
  if (before.some((line, i) => b[i] !== line)) return false
  if (after.some((line, i) => b[b.length - after.length + i] !== line)) return false
  return b.slice(before.length, b.length - after.length).every((line) => !/^\S/.test(line) || /^- \d{4}-\d{2}-\d{2}: /.test(line))
}

/**
 * Whether `head` is `base` with whole top-level list items removed (a `- `
 * or `1. ` line at the margin, with every line indented under it), and
 * blank lines: a done item leaving TODO.md. A heading, a paragraph, a
 * sub-item (which may be a constraint on its item) or part of an item
 * removed, or a line added or changed, is not.
 */
export function onlyRemovesLines(base, head) {
  const a = base.split("\n")
  const b = head.split("\n")
  const removed = new Set()
  let i = 0
  for (const line of b) {
    while (i < a.length && a[i] !== line) removed.add(i++)
    if (i === a.length) return false
    i++
  }
  while (i < a.length) removed.add(i++)
  const indent = (line) => line.length - line.trimStart().length
  // Each item's lines: its own, and every line after it indented deeper,
  // blank lines between them included.
  const items = []
  for (let start = 0; start < a.length; start++) {
    if (!/^(?:[-*+]|\d+[.)])\s/.test(a[start])) continue
    let end = start
    for (let j = start + 1; j < a.length; j++) {
      if (!a[j].trim()) continue
      if (indent(a[j]) === 0) break
      end = j
    }
    items.push({ start, end })
  }
  for (const r of removed) {
    if (!a[r].trim()) continue
    const item = items.find((x) => x.start <= r && r <= x.end)
    if (!item) return false
    for (let j = item.start; j <= item.end; j++) if (!removed.has(j)) return false
  }
  return true
}

/**
 * A spec's `csp:` front matter value, read as widgets/_shared/csp.mjs's
 * `specCsp` reads it for the build and check-widgets (copied, since the
 * check imports nothing outside scripts/guardrails/; classify.test.mjs holds
 * the two equal).
 */
export function specCsp(specText) {
  const front = /^---\n([\s\S]*?)\n---/.exec(String(specText))?.[1] ?? ""
  for (const line of front.split("\n")) {
    const kv = /^([\w-]+):[ \t]*(.*)$/.exec(line.trim())
    if (kv && kv[1] === "csp") return kv[2].trim()
  }
  return ""
}

/**
 * The catalog entries (`"<catalog> <name>"`) some manifest uses as a build
 * or check dependency (`buildsOrChecks`), at the base, the head or the base
 * branch's tip: a catalog entry is one when any of them says so.
 */
function catalogUsedToBuild({ files, read, basePaths, tip }) {
  const used = new Set()
  const manifests = (paths) => paths.filter((p) => /(^|\/)package\.json$/.test(p) && !/(^|\/)node_modules\//.test(p))
  const added = files.filter((f) => f.status !== "D").map((f) => f.path)
  const sources = [
    [read.base, manifests(basePaths)],
    [read.head, manifests([...basePaths, ...added])],
  ]
  if (tip) sources.push([tip.read, manifests(tip.paths)])
  for (const [reader, paths] of sources) {
    for (const path of paths) {
      let manifest
      try {
        manifest = JSON.parse(reader(path) ?? "null")
      } catch {
        continue
      }
      for (const field of DEPENDENCY_FIELDS) {
        for (const [name, specifier] of Object.entries(manifest?.[field] ?? {})) {
          const m = /^catalog:(.*)$/.exec(String(specifier))
          if (m && buildsOrChecks(path, field, name)) used.add(`${m[1] || "default"} ${name}`)
        }
      }
    }
  }
  return used
}

const code = (s) => "`" + String(s).replace(/[`\u0000-\u001f\u007f]/g, "?") + "`"

/** One line of a check's summary: no control character, so nothing in it reads as a workflow command. */
const oneLine = (s) => String(s).replace(/[\u0000-\u001f\u007f]/g, "?")

/**
 * Sorts a pull request's changes. Returns:
 * - `delivery`: whether every change is on ADR 0028's list (author aside);
 * - `reasons`: why it isn't, as lines: the warnings (ADR 0031, decision 3);
 * - `blocked`: what weakens an install's defences (decision 4), as lines;
 * - `checks`: the packages to look up in the registry.
 *
 * `files`: `[{ status, path }]`; `read.base(path)` and `read.head(path)` give
 * a file's text or null; `basePaths`: every path at the base.
 */
export function sortChanges({ files, read, basePaths, releaseAuthor, tip }) {
  const reasons = []
  const blocked = []
  const checks = []
  const edges = []
  // What is guarded is read at the merge-base and at the base branch's tip
  // (`tip`: `{ read, paths }`): a pull request merges into the tip, and a
  // branch started long ago mustn't miss an import added since.
  const baseHas = new Set([...basePaths, ...(tip?.paths ?? [])])
  const guarded = importClosure(closureRoots(basePaths), read.base)
  if (tip) for (const f of importClosure(closureRoots(tip.paths), tip.read)) guarded.add(f)
  // A major of what builds or checks is a warning (ADR 0030, decision 2;
  // ADR 0031, decision 3): a range is read through the workspace's catalog
  // where it says `catalog:`, at the base for where it moves from, and at
  // the head and the base branch's tip for where it moves to, since the
  // pull request merges into the tip.
  const catalogs = {
    base: catalogEntries(read.base("pnpm-workspace.yaml")),
    head: catalogEntries(read.head("pnpm-workspace.yaml")),
    tip: tip ? catalogEntries(tip.read("pnpm-workspace.yaml")) : null,
  }
  const majors = (moves) => moves.map((m) => `${oneLine(m.name)} ${oneLine(m.from)} to ${oneLine(m.to)}`).join(", ")

  for (const { status, path, mode } of files) {
    const why = (text) => reasons.push(`${code(path)}: ${text}`)
    const block = (text) => blocked.push(`${code(path)}: ${text}`)
    let m

    // ADR 0031, decision 4, before anything else: these block, whatever
    // else the change is.
    if (INSTALL_BLOCKED.some((re) => re.test(path))) {
      block("an `.npmrc`, a pnpmfile or a git hook: what protects an install, or runs at one or at a commit")
      continue
    }
    if (/(^|\/)package\.json$/.test(path) && status !== "D") {
      for (const p of manifestDefences(status === "A" ? null : read.base(path), read.head(path))) block(oneLine(p))
    }
    if (/(^|\/)pnpm-workspace\.yaml$/.test(path)) {
      if (status === "D") block("removes a workspace file, and minimumReleaseAge with it")
      else for (const p of workspaceDefences(status === "A" ? null : read.base(path), read.head(path))) block(oneLine(p))
    }
    if (/(^|\/)pnpm-lock\.yaml$/.test(path) && status === "A") block("a lockfile added: the check can't hold it to the registry")
    if (/(^|\/)(package\.json|pnpm-workspace\.yaml|pnpm-lock\.yaml)$/.test(path) && status !== "D" && mode !== undefined && mode !== "100644" && mode !== "100755") {
      block(`not a regular file (mode ${oneLine(mode)}): an install would read what it points to, unchecked`)
    }

    // A symlink or a submodule is never delivery, whatever its path.
    if (status !== "D" && mode !== undefined && mode !== "100644" && mode !== "100755") {
      why(`not a regular file (mode ${oneLine(mode)})`)
      continue
    }

    if (ANYWHERE_GUARDED.some((re) => re.test(path))) {
      why("instructions or configuration for agents, tools or the package manager")
      continue
    }
    if (/(^|\/)package\.json$/.test(path) && status !== "M") {
      why(status === "A" ? "a package added" : "a package removed")
      continue
    }
    if (/(^|\/)package\.json$/.test(path)) {
      const change = manifestChange(read.base(path), read.head(path))
      if (change.versionChanged && !releaseAuthor) {
        // A catalog widget's release raises its version in an agent's pull
        // request until ADR 0027's train lands (ADR 0029, step 3): the
        // maintainer approves it. A published package's moves only in the
        // Version Packages pull request.
        let isPrivate = false
        try {
          isPrivate = JSON.parse(read.base(path)).private === true
        } catch {}
        if (/^widgets\/[a-z0-9][a-z0-9-]*\/package\.json$/.test(path) && isPrivate) why("raises the widget's version: a release")
        else if (path === "apps/www/package.json") why("changes the site's version: a raise is a publication (publish.yml), a release with its release review (AGENTS.md)")
        else why("moves a published package's version: release.yml publishes it on the merge, so it is a release, with its release review (AGENTS.md)")
      }
      if (change.problems.length) why(change.problems.map(oneLine).join("; "))
      const major = change.ranges.filter(
        (r) =>
          buildsOrChecks(path, r.field, r.name) &&
          [catalogs.head, catalogs.tip].some((to) => to && movesMajor(resolveRange(r.from, r.name, catalogs.base), resolveRange(r.to, r.name, to))),
      )
      if (major.length) why(`a major of what builds or checks (${majors(major)})`)
      continue
    }
    if (/(^|\/)(pnpm-workspace\.yaml|pnpm-lock\.yaml)$/.test(path) && status !== "M") {
      why(status === "A" ? "a workspace or lockfile added" : "a workspace or lockfile removed")
      continue
    }
    if (/(^|\/)pnpm-workspace\.yaml$/.test(path) && status === "M") {
      const { problems, moved } = workspaceChange(read.base(path), read.head(path))
      if (problems.length) why(problems.map(oneLine).join("; "))
      const used = moved.length ? catalogUsedToBuild({ files, read, basePaths, tip }) : new Set()
      const major = moved.filter(
        (e) => (e.catalog === null || used.has(`${e.catalog} ${e.name}`) || buildsOrChecks("", "", e.name)) && movesMajor(e.from, e.to),
      )
      if (major.length) why(`a major of what builds or checks, through the catalog (${majors(major)})`)
      continue
    }
    if (path === "pnpm-lock.yaml" && status === "M") {
      const change = lockfileChange(read.base(path), read.head(path))
      if (change.blocked.length) block(change.blocked.map(oneLine).join("; "))
      if (change.problems.length) why(change.problems.map(oneLine).join("; "))
      checks.push(...change.toCheck)
      edges.push(...change.edges)
      continue
    }
    if (guarded.has(path)) {
      why("a guardrail's code (what builds, checks, packs or deploys: the catalog's build, the scripts, the configuration files, and what they import)")
      continue
    }
    if (/\.css$/i.test(path) && status !== "D" && cssRunsCode(read.base(path), read.head(path))) {
      why("adds an `@plugin` or `@config` line, or imports a file that isn't a stylesheet: the build loads and runs that module, or reads it unchecked")
      continue
    }
    if (status !== "D" && addsCssQuery(read.base(path), read.head(path))) {
      why("adds a `lang.css` query: the build reads that file as a stylesheet, unchecked, and runs its `@plugin` lines")
      continue
    }
    // A widget's code (ADR 0030): it reaches its users only through a
    // release. Its index.html and public/ stay guarded: the build places the
    // CSP in index.html, and a public/ page ships without it (ADR 0016).
    if ((m = /^widgets\/([a-z0-9][a-z0-9-]*)\/src\//.exec(path))) {
      if (!baseHas.has(`widgets/${m[1]}/package.json`)) why("a widget the base doesn't have (a new widget's first pull request)")
      continue
    }
    if ((m = /^widgets\/([a-z0-9][a-z0-9-]*)\/SPEC\.md$/.exec(path))) {
      if (status !== "M") why("a spec added or removed")
      else {
        const kept = new Set(criteria(read.head(path)))
        const removed = criteria(read.base(path)).filter((id) => !kept.has(id))
        if (removed.length) why(`removes ${removed.join(", ")}`)
        // A host or scheme added to the policy lets the widget send data
        // out, and /dev/ shares the released widgets' origin until ADR
        // 0028's decision 9 isolates it (ADR 0030).
        if (specCsp(read.base(path)) !== specCsp(read.head(path))) why("changes the widget's Content Security Policy (`csp:`)")
        // The bundle budget check-widgets --sizes holds the widget to.
        if (raisesBundleKb(read.base(path), read.head(path))) why("raises or sets the widget's bundle budget (`bundle-kb:`), a check's limit")
      }
      continue
    }
    if (path.startsWith("widgets/_shared/")) {
      if (SHARED_GUARDED.some((re) => re.test(path))) why("builds or checks the catalog")
      else if (testsGuarded(path, [read.base(path), read.head(path)], guarded, read.base)) why("tests a guardrail's code")
      continue
    }
    if (/^packages\/[^/]+\/tests\//.test(path) && testsGuarded(path, [read.base(path), read.head(path)], guarded, read.base)) {
      why("tests a guardrail's code")
      continue
    }
    // npm-facing code (ADR 0030): it reaches npm only through a release,
    // which the maintainer approves after a review of everything it ships.
    // A package the base has: a new one is the maintainer's (its manifest).
    if ((m = /^packages\/([^/]+)\/(?:src\/|bin\/|README\.md$)/.exec(path))) {
      if (!baseHas.has(`packages/${m[1]}/package.json`)) why("a package the base doesn't have")
      continue
    }
    if (/^packages\/core\/api\/([^/]+\.api\.md|reference\.json)$/.test(path)) continue
    if (/^templates\/grist-widget-template-vite\/(src\/|README\.md$)/.test(path)) continue
    if ((m = /^packages\/([^/]+)\/tests\//.exec(path))) {
      if (!baseHas.has(`packages/${m[1]}/package.json`)) why("a package the base doesn't have")
      continue
    }
    if (/^\.changeset\/[^/]+\.md$/.test(path) && path !== ".changeset/README.md") {
      if (status !== "A") why("a changeset changed or removed (only an added one is delivery)")
      continue
    }
    // The site's pages (ADR 0030). Its code runs in the build that places
    // the released widgets, so it stays a guardrail until ADR 0028's
    // decision 9 builds them apart.
    if (path.startsWith("apps/www/content/") || path.startsWith("catalog/")) continue
    if (path.startsWith("docs/")) {
      // The upkeep log only grows: a run's line added tells no agent what
      // to do. Anything else in it, its header or a past line changed, is
      // a procedure's.
      if (path === "docs/operations/upkeep-log.md" && status === "M" && onlyAddsRunLines(read.base(path), read.head(path))) continue
      if (/^docs\/(decisions|operations)\//.test(path)) why("a decision or a procedure")
      continue
    }
    if (path === "TODO.md") {
      if (status !== "M" || !onlyRemovesLines(read.base(path), read.head(path))) why("adds or changes more than whole items: an instruction to agents")
      continue
    }
    why(status === "A" ? "a file outside what is delivery" : "outside what is delivery")
  }
  // A widget's version is released only by a publication, the site's raise
  // (publish.yml, ADR 0031): raised alone, no run releases it, and the next
  // publication refuses it once what it is built from has changed.
  const versionOf = (text) => {
    try {
      const v = JSON.parse(text ?? "null")?.version
      return typeof v === "string" && /^\d+\.\d+\.\d+$/.test(v) ? v.split(".").map(Number) : null
    } catch {
      return null
    }
  }
  // Whether x.y.z `a` is above `b` (a missing `b` counts as below anything).
  const above = (a, b) => {
    if (!a) return false
    if (!b) return true
    for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i]
    return false
  }
  const widgetRaised = files.some(
    ({ status, path }) => status !== "D" && /^widgets\/[a-z0-9][a-z0-9-]*\/package\.json$/.test(path) && above(versionOf(read.head(path)), versionOf(read.base(path))),
  )
  // publish.yml compares with main's tip before the merge: the site is
  // raised only above both the merge base's version and the tip's.
  const site = "apps/www/package.json"
  const siteHead = versionOf(read.head(site))
  const siteRaised = above(siteHead, versionOf(read.base(site))) && (!tip || above(siteHead, versionOf(tip.read(site))))
  if (widgetRaised && !siteRaised && !releaseAuthor) {
    reasons.push(`${code(site)}: a widget's version is raised without the site's above main's: publish.yml runs only on the site's raise, so no run would release it (AGENTS.md); raise the site's version above main's in the same pull request`)
  }
  return { delivery: reasons.length === 0 && blocked.length === 0, reasons, blocked, checks, edges, baseHas }
}

/**
 * The maintainer's approval of the head: their latest review that approves
 * or asks for changes (a comment counts for neither) approves, and is of the
 * head commit, and wasn't dismissed.
 */
export function approvedHead(reviews, maintainer, headSha) {
  const theirs = reviews.filter((r) => r.user?.login === maintainer && ["APPROVED", "CHANGES_REQUESTED", "DISMISSED"].includes(r.state))
  const last = theirs.at(-1)
  return Boolean(last && last.state === "APPROVED" && last.commit_id === headSha)
}

/** What the registry doesn't vouch for in the lockfile's changes: a frozen install trusts the lockfile. */
async function registryBlocks(sorted, { read, tip, lookup, now }) {
  if (!sorted.checks.length && !sorted.edges.length) return []
  // The stricter of the merge-base's and the tip's minimumReleaseAge.
  const ages = [read.base("pnpm-workspace.yaml"), tip?.read("pnpm-workspace.yaml")].filter((t) => t != null).map(minimumReleaseAge)
  const minAge = ages.some((x) => x === null) ? null : Math.max(...ages)
  const problems = await checkRegistry(sorted.checks, { lookup, minAgeMinutes: minAge ?? NaN, now, edges: sorted.edges })
  return problems.map((p) => `registry: ${oneLine(p)}`)
}

/**
 * ci.yml's `supply-chain` job (ADR 0034): what in a change weakens an
 * install's defences (ADR 0031, decision 4), and nothing else. Each line
 * blocks; only the maintainer merges past it.
 */
export async function supplyChainProblems({ files, read, basePaths, tip, lookup, now }) {
  const sorted = sortChanges({ files, read, basePaths, releaseAuthor: false, tip })
  return [...sorted.blocked, ...(await registryBlocks(sorted, { read, tip, lookup, now }))]
}

/**
 * What a Version Packages pull request may change, as release.yml's
 * `version-pr` writes it: the two published packages' `package.json`
 * (their `version`, raised, and nothing else) and `CHANGELOG.md`, and
 * changesets deleted. Returns what it changes beyond that.
 */
export function beyondVersionPackages(files, read) {
  const out = []
  for (const { status, path, mode } of files) {
    const why = (text) => out.push(`${code(path)}: ${text}`)
    if (mode !== undefined && status !== "D" && mode !== "100644") why(`mode ${oneLine(mode)}`)
    else if (/^packages\/(core|create-grist-widget)\/CHANGELOG\.md$/.test(path) && status === "M") continue
    else if (/^\.changeset\/[^/]+\.md$/.test(path) && path !== ".changeset/README.md" && status === "D") continue
    else if (/^packages\/(core|create-grist-widget)\/package\.json$/.test(path) && status === "M") {
      let base
      let head
      try {
        base = JSON.parse(read.base(path))
        head = JSON.parse(read.head(path))
      } catch {
        why("not JSON")
        continue
      }
      if (JSON.stringify({ ...base, version: null }) !== JSON.stringify({ ...head, version: null })) why("changes more than its version")
      else if (!raisesVersion(base.version, head.version)) why(`moves its version from ${oneLine(base.version)} to ${oneLine(head.version)}, not up`)
    } else why(status === "D" ? "removed" : status === "A" ? "added" : "changed")
  }
  return out
}

/**
 * The `guardrails` check for a pull request: `{ conclusion, title, summary }`
 * (ADR 0031, decisions 3 and 4):
 * - `failure` when it weakens an install's defences, until the maintainer's
 *   approving review of the head commit (`success` then);
 * - `neutral` with its warnings: it merges, after the independent review
 *   that a warning asks for (`independent-review.md`);
 * - `success` with none.
 *
 * - `pr`: the REST pull request (user, head, base);
 * - `reviews`: the REST reviews, oldest first;
 * - `config`: `.github/guardrails.json` from the base;
 * - `lookup(name)`: the registry's document for a package.
 */
export async function guardrailsCheck({ pr, reviews, files, read, basePaths, tip, config, lookup, now }) {
  const author = pr.user?.login
  const headSha = pr.head?.sha
  const sameRepo = pr.head?.repo?.full_name === pr.base?.repo?.full_name
  // The Version Packages pull request: its bot, from its own branch, with
  // only what release.yml writes. Anything more from that author and branch
  // (which an agent can push to) is read as any other pull request, with a
  // warning.
  let releaseAuthor = sameRepo && config.releaseAuthors.includes(author) && pr.head?.ref === "changeset-release/main"
  const warnings = []
  const beyond = releaseAuthor ? beyondVersionPackages(files, read) : []
  if (beyond.length) {
    releaseAuthor = false
    warnings.push(...beyond.map((l) => `the Version Packages pull request changes more than release.yml writes: ${l}`))
  }
  if (releaseAuthor) {
    // Only the two packages' versions raised, their changelogs and the
    // changesets consumed: nothing that installs or runs. Its release review
    // reads it, and the `npm` environment's approval is the release (ADR
    // 0031, decision 1).
    return {
      conclusion: "success",
      title: "The Version Packages pull request: only what release.yml writes",
      summary: "Its release review reads it before an agent merges it, and the maintainer's approval of the `npm` environment is the release (ADR 0031, decision 1).",
    }
  }
  const sorted = sortChanges({ files, read, basePaths, releaseAuthor, tip })
  warnings.push(...sorted.reasons)
  const blocked = [...sorted.blocked, ...(await registryBlocks(sorted, { read, tip, lookup, now }))]
  if (!sameRepo) warnings.push("its commits come from a fork")
  if (![...config.agents, config.dependabot].includes(author)) warnings.push(`its author, ${code(author)}, isn't the agents' identity or Dependabot`)

  const lines = (list) => list.map((l) => `- ${l}`).join("\n")
  const sha = String(headSha).slice(0, 7)
  const warned = warnings.length
    ? `\n\nWarnings (ADR 0031, decision 3): an independent review before an agent merges it, each warning written on the pull request and told to the maintainer, and in the next publication's summary:\n\n${lines(warnings)}`
    : ""
  if (blocked.length) {
    const why = `It weakens what protects an install (ADR 0031, decision 4), which the maintainer's go lifts:\n\n${lines(blocked)}${warned}`
    if (approvedHead(reviews, config.maintainer, headSha)) {
      // The approval lifts the block, not the warnings: they stay neutral,
      // so the job still annotates them.
      const title = `Install defences: approved by the maintainer at ${sha}`
      if (warnings.length) return { conclusion: "neutral", title: `${title}; ${warnings.length} warning${warnings.length === 1 ? "" : "s"}: an independent review before an agent merges`, summary: why }
      return { conclusion: "success", title, summary: why }
    }
    return { conclusion: "failure", title: `Blocked: weakens an install's defences; needs the maintainer's approving review of ${sha}`, summary: why }
  }
  if (warned) {
    return { conclusion: "neutral", title: `${warnings.length} warning${warnings.length === 1 ? "" : "s"}: an independent review before an agent merges`, summary: warned.trimStart() }
  }
  return {
    conclusion: "success",
    title: "No warning",
    summary:
      "Every change is on ADR 0028's list of delivery, by an author it lists, and none weakens an install's defences. This isn't merge authority: AGENTS.md's \"Who merges what\" decides.",
  }
}
