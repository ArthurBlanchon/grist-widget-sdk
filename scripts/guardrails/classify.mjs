// ADR 0028, decision 3: what is delivery is listed; everything else is a
// guardrail, which needs the maintainer's approving review of the head
// commit. A `version` moves only in the Version Packages pull request
// (its author is in .github/guardrails.json's releaseAuthors).
//
// The `guardrails` check runs this from the base branch, on the pull request
// read as data: the paths it changes, and the base's and the head's text of
// each. It runs none of it. Node's built-ins only.

import { dirname, posix } from "node:path"

import { checkRegistry, lockfileChange, manifestChange, minimumReleaseAge, workspaceChange } from "./deps.mjs"
import { criteria } from "./tests-check.mjs"

/** The CLI's security modules (ADR 0028, decision 3): the guardrails of every widget repository made with it. */
export const CLI_SECURITY = ["protect", "deploy", "age-exceptions", "release-check", "verify-release", "upgrade"].map(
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
]

/** The relative imports of a module's source. */
export const relativeImports = (source) =>
  [...(source ?? "").matchAll(/(?:\bfrom\s*|^\s*import\s*|\bimport\s*\(\s*|\brequire\s*\(\s*)["'](\.{1,2}\/[^"']+)["']/gm)].map((m) => m[1])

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

/** Whether `head` keeps every line of `base` it keeps, in order, and adds none: only lines removed. */
export function onlyRemovesLines(base, head) {
  const a = base.split("\n")
  const b = head.split("\n")
  let i = 0
  for (const line of b) {
    while (i < a.length && a[i] !== line) i++
    if (i === a.length) return false
    i++
  }
  return true
}

const code = (s) => "`" + String(s).replace(/[`\r\n]/g, "?") + "`"

/**
 * Sorts a pull request's changes. Returns:
 * - `delivery`: whether every change is on ADR 0028's list (author aside);
 * - `reasons`: why it isn't, as lines;
 * - `refused`: what no approval lifts (a `version` moved outside the release
 *   App's pull requests);
 * - `checks`: the packages to look up in the registry.
 *
 * `files`: `[{ status, path }]`; `read.base(path)` and `read.head(path)` give
 * a file's text or null; `basePaths`: every path at the base.
 */
export function sortChanges({ files, read, basePaths, releaseAuthor }) {
  const reasons = []
  const refused = []
  const checks = []
  const baseHas = new Set(basePaths)
  const guarded = new Set([...importClosure(["widgets/_shared/vite.ts"], read.base), ...importClosure(CLI_SECURITY, read.base)])

  for (const { status, path } of files) {
    const why = (text) => reasons.push(`${code(path)}: ${text}`)
    let m

    if (/(^|\/)package\.json$/.test(path) && status === "M") {
      const change = manifestChange(read.base(path), read.head(path))
      if (change.versionChanged && !releaseAuthor) refused.push(`${code(path)}: moves its version, which only the Version Packages pull request does`)
      if (change.problems.length) why(change.problems.join("; "))
      continue
    }
    if (/(^|\/)pnpm-workspace\.yaml$/.test(path) && status === "M") {
      const { problems } = workspaceChange(read.base(path), read.head(path))
      if (problems.length) why(problems.join("; "))
      continue
    }
    if (path === "pnpm-lock.yaml" && status === "M") {
      const change = lockfileChange(read.base(path), read.head(path))
      if (change.problems.length) why(change.problems.join("; "))
      checks.push(...change.toCheck)
      continue
    }
    if (guarded.has(path)) {
      why("a guardrail's code (the CLI's security modules, the catalog's build, and what they import)")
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
      continue
    }
    if ((m = /^packages\/[^/]+\/(src|tests)\//.exec(path))) continue
    if (path.startsWith("templates/grist-widget-template-vite/src/")) continue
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
      if (status !== "M" || !onlyRemovesLines(read.base(path), read.head(path))) why("adds or changes an item: an instruction to agents")
      continue
    }
    why(status === "A" ? "a file outside what is delivery" : "outside what is delivery")
  }
  return { delivery: reasons.length === 0, reasons, refused, checks, baseHas }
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
 * The `guardrails` check for a pull request: `{ conclusion, title, summary }`.
 * - `pr`: the REST pull request (user, head, base);
 * - `reviews`: the REST reviews, oldest first;
 * - `config`: `.github/guardrails.json` from the base;
 * - `lookup(name)`: the registry's document for a package.
 */
export async function guardrailsCheck({ pr, reviews, files, read, basePaths, config, lookup, now }) {
  const author = pr.user?.login
  const headSha = pr.head?.sha
  const sameRepo = pr.head?.repo?.full_name === pr.base?.repo?.full_name
  const releaseAuthor = sameRepo && config.releaseAuthors.includes(author)
  const sorted = sortChanges({ files, read, basePaths, releaseAuthor })
  const reasons = [...sorted.reasons]
  if (sorted.checks.length) {
    const minAge = minimumReleaseAge(read.base("pnpm-workspace.yaml"))
    const problems = await checkRegistry(sorted.checks, { lookup, minAgeMinutes: minAge ?? NaN, now })
    for (const p of problems) reasons.push(`registry: ${p}`)
  }
  if (!sameRepo) reasons.push("its commits come from a fork")
  if (![...config.agents, config.dependabot].includes(author)) reasons.push(`its author, ${code(author)}, isn't the agents' identity or Dependabot`)

  const lines = (list) => list.map((l) => `- ${l}`).join("\n")
  const sha = String(headSha).slice(0, 7)
  if (sorted.refused.length) {
    return { conclusion: "failure", title: "Refused: a version moved outside the Version Packages pull request", summary: lines(sorted.refused) }
  }
  if (!reasons.length) return { conclusion: "success", title: "Delivery", summary: "Every change is on ADR 0028's list of delivery, by an author it lists." }
  const why = `It needs the maintainer's approval because:\n\n${lines(reasons)}`
  if (approvedHead(reviews, config.maintainer, headSha)) {
    return { conclusion: "success", title: `Guardrail, approved by the maintainer at ${sha}`, summary: why }
  }
  return { conclusion: "failure", title: `Guardrail: needs the maintainer's approving review of ${sha}`, summary: why }
}
