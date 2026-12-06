// ADR 0028, decision 3: what is delivery is listed; everything else is a
// guardrail, which needs the maintainer's approving review of the head
// commit. A `version` moves only in the Version Packages pull request
// (its author is in .github/guardrails.json's releaseAuthors).
//
// The `guardrails` check runs this as the base branch's tip has it, on the
// pull request read as data: the paths it changes, and the base's and the
// head's text of each. It runs none of it. Node's built-ins only.

import { dirname, posix } from "node:path"

import { checkRegistry, lockfileChange, manifestChange, minimumReleaseAge, raisesVersion, workspaceChange } from "./deps.mjs"
import { criteria } from "./tests-check.mjs"

/**
 * The CLI's security modules (ADR 0028, decision 3): the guardrails of every
 * widget repository made with it. `update` (the 7-day age on SDK updates)
 * and `package-manager` (installs with pnpm, for its age check) are
 * stricter than the ADR's list.
 */
export const CLI_SECURITY = ["protect", "deploy", "age-exceptions", "release-check", "verify-release", "upgrade", "update", "package-manager"].map(
  (m) => `packages/create-grist-widget/src/${m}.mjs`,
)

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
]

/**
 * The roots of the guarded import closure: the CLI's security modules, its
 * entry, and its deploy (which runs next to a write token in every widget
 * repository),
 * the catalog's build, and every script CI, a release or a deploy runs.
 * What they import is a guardrail too.
 */
export const closureRoots = (basePaths) => [
  "widgets/_shared/vite.ts",
  ...basePaths.filter((p) => /\.(m?js|cjs|tsx?|mts)$/.test(p) && SHARED_GUARDED.some((re) => re.test(p))),
  ...CLI_SECURITY,
  "packages/create-grist-widget/bin/grist-widget-deploy.mjs",
  // Its entry: what it imports runs in the process that runs `protect` and `upgrade`.
  "packages/create-grist-widget/bin/create-grist-widget.mjs",
  ...basePaths.filter((p) => /^scripts\/.+\.(m?js|cjs|ts|mts)$/.test(p)),
]

/**
 * Whether a package's test (or a `widgets/_shared/*.test.*`) tests guarded
 * code: what it imports reaches a guarded module, it names one by its path
 * in the package (as deploy-imports.test.mjs does) or runs the package's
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
    if (mine.some((rel) => text.includes(rel)) || /\bbin\//.test(text)) return true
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
 * Every file `roots` import, themselves included, following relative imports
 * through `read` (the base's text). An import is tried as written, then with
 * the usual extensions.
 */
export function importClosure(roots, read) {
  const seen = new Set()
  const queue = [...roots]
  while (queue.length) {
    const file = queue.shift()
    if (seen.has(file)) continue
    const text = read(file)
    if (text === null) continue
    seen.add(file)
    for (const spec of relativeImports(text)) {
      const target = posix.normalize(posix.join(dirname(file), spec))
      const found = ["", ".ts", ".tsx", ".mts", ".mjs", ".js", "/index.ts", "/index.mjs"].map((x) => target + x).find((p) => read(p) !== null)
      if (found) queue.push(found)
    }
  }
  return seen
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

const code = (s) => "`" + String(s).replace(/[`\u0000-\u001f\u007f]/g, "?") + "`"

/** One line of a check's summary: no control character, so nothing in it reads as a workflow command. */
const oneLine = (s) => String(s).replace(/[\u0000-\u001f\u007f]/g, "?")

/**
 * Sorts a pull request's changes. Returns:
 * - `delivery`: whether every change is on ADR 0028's list (author aside);
 * - `reasons`: why it isn't, as lines;
 * - `refused`: what no approval lifts (a published package's `version`
 *   moved outside the Version Packages pull request);
 * - `checks`: the packages to look up in the registry.
 *
 * `files`: `[{ status, path }]`; `read.base(path)` and `read.head(path)` give
 * a file's text or null; `basePaths`: every path at the base.
 */
export function sortChanges({ files, read, basePaths, releaseAuthor, tip }) {
  const reasons = []
  const refused = []
  const checks = []
  const edges = []
  // What is guarded is read at the merge-base and at the base branch's tip
  // (`tip`: `{ read, paths }`): a pull request merges into the tip, and a
  // branch started long ago mustn't miss an import added since.
  const baseHas = new Set([...basePaths, ...(tip?.paths ?? [])])
  const guarded = importClosure(closureRoots(basePaths), read.base)
  if (tip) for (const f of importClosure(closureRoots(tip.paths), tip.read)) guarded.add(f)

  for (const { status, path, mode } of files) {
    const why = (text) => reasons.push(`${code(path)}: ${text}`)
    let m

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
        else refused.push(`${code(path)}: moves its version, which only the Version Packages pull request does`)
      }
      if (change.problems.length) why(change.problems.map(oneLine).join("; "))
      continue
    }
    if (/(^|\/)(pnpm-workspace\.yaml|pnpm-lock\.yaml)$/.test(path) && status !== "M") {
      why(status === "A" ? "a workspace or lockfile added" : "a workspace or lockfile removed")
      continue
    }
    if (/(^|\/)pnpm-workspace\.yaml$/.test(path) && status === "M") {
      const { problems } = workspaceChange(read.base(path), read.head(path))
      if (problems.length) why(problems.map(oneLine).join("; "))
      continue
    }
    if (path === "pnpm-lock.yaml" && status === "M") {
      const change = lockfileChange(read.base(path), read.head(path))
      if (change.problems.length) why(change.problems.map(oneLine).join("; "))
      checks.push(...change.toCheck)
      edges.push(...change.edges)
      continue
    }
    if (guarded.has(path)) {
      why("a guardrail's code (the CLI's security modules and deploy, the catalog's build, the scripts CI runs, and what they import)")
      continue
    }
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
    // npm-facing code keeps the maintainer's approval until ADR 0029's step 4
    // (the release review and the isolation): until then a widget's release
    // bundles main's SDK, and /dev/ runs it on the released widgets' origin.
    if (/^packages\/[^/]+\/src\//.test(path) || path.startsWith("templates/grist-widget-template-vite/src/")) {
      why("npm-facing code: the maintainer's approval until ADR 0029's step 4")
      continue
    }
    if (/^packages\/[^/]+\/tests\//.test(path)) continue
    if (/^\.changeset\/[^/]+\.md$/.test(path) && path !== ".changeset/README.md") {
      if (status !== "A") why("a changeset changed or removed (only an added one is delivery)")
      continue
    }
    if (path.startsWith("apps/www/content/") || path.startsWith("catalog/")) continue
    if (path.startsWith("docs/")) {
      if (/^docs\/(decisions|operations)\//.test(path)) why("a decision or a procedure")
      continue
    }
    if (path === "TODO.md") {
      if (status !== "M" || !onlyRemovesLines(read.base(path), read.head(path))) why("adds or changes more than whole items: an instruction to agents")
      continue
    }
    why(status === "A" ? "a file outside what is delivery" : "outside what is delivery")
  }
  return { delivery: reasons.length === 0, reasons, refused, checks, edges, baseHas }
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
 * The `guardrails` check for a pull request: `{ conclusion, title, summary }`.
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
  // (which an agent can push to) is refused, whatever the approval.
  const releaseAuthor = sameRepo && config.releaseAuthors.includes(author) && pr.head?.ref === "changeset-release/main"
  const beyond = releaseAuthor ? beyondVersionPackages(files, read) : []
  if (beyond.length) {
    return {
      conclusion: "failure",
      title: "Refused: the Version Packages pull request changes more than release.yml writes",
      summary: beyond.map((l) => `- ${l}`).join("\n"),
    }
  }
  const sorted = sortChanges({ files, read, basePaths, releaseAuthor, tip })
  const reasons = [...sorted.reasons]
  if (sorted.checks.length || sorted.edges.length) {
    // The stricter of the merge-base's and the tip's.
    const ages = [read.base("pnpm-workspace.yaml"), tip?.read("pnpm-workspace.yaml")].filter((t) => t != null).map(minimumReleaseAge)
    const minAge = ages.some((x) => x === null) ? null : Math.max(...ages)
    const problems = await checkRegistry(sorted.checks, { lookup, minAgeMinutes: minAge ?? NaN, now, edges: sorted.edges })
    for (const p of problems) reasons.push(`registry: ${oneLine(p)}`)
  }
  if (!sameRepo) reasons.push("its commits come from a fork")
  if (![...config.agents, config.dependabot].includes(author)) reasons.push(`its author, ${code(author)}, isn't the agents' identity or Dependabot`)

  const lines = (list) => list.map((l) => `- ${l}`).join("\n")
  const sha = String(headSha).slice(0, 7)
  if (sorted.refused.length) {
    return { conclusion: "failure", title: "Refused: a version moved outside the Version Packages pull request", summary: lines(sorted.refused) }
  }
  if (!reasons.length) {
    return {
      conclusion: "success",
      title: "Delivery",
      summary:
        "Every change is on ADR 0028's list of delivery, by an author it lists. This isn't merge authority: AGENTS.md's \"Who merges what\" decides (ADR 0029, decision 4), and its table is the whole list. For example, a dependency's major, or a widget's breaking change or new outbound host, needs the maintainer's go.",
    }
  }
  const why = `It needs the maintainer's approval because:\n\n${lines(reasons)}`
  if (approvedHead(reviews, config.maintainer, headSha)) {
    return { conclusion: "success", title: `Guardrail, approved by the maintainer at ${sha}`, summary: why }
  }
  return { conclusion: "failure", title: `Guardrail: needs the maintainer's approving review of ${sha}`, summary: why }
}
