#!/usr/bin/env node
// node scripts/guardrails/run.mjs <pull request number>
//   HEAD_SHA: the head commit this run belongs to (the event's)
//   BASE_REF: the base branch the event names; DEFAULT_BRANCH: the default
//
// Computes the `guardrails` and `tests` checks of a pull request (ADR 0028,
// decision 3), in a checkout of its merge commit (`pull_request` or
// `pull_request_review`): the first parent is the base branch's tip, the
// second the pull request's head. It reads the pull request as data: its
// metadata and reviews from GitHub's API (gh, with a read-only GH_TOKEN),
// its files with `git cat-file`, and the registry for the packages its
// lockfile adds. It installs, builds and runs none of it. This script runs
// as the base branch's tip has it (guardrails.yml runs it from a worktree of
// the merge commit's first parent), and reads `.github/guardrails.json` and
// `.github/CODEOWNERS` there too. CODEOWNERS is the second lock, once
// main's ruleset requires the code owner's review: a pull request that
// changes a path where every change is a guardrail (`.github/` and
// `scripts/` among them) needs the maintainer's review in GitHub. If the
// base's CODEOWNERS doesn't hold the checks' own files, GitHub reports
// errors in it, or main requires the checks without that review, no pull
// request is delivery.
//
// Writes `result` (base64 JSON: { guardrails, tests }, each { conclusion,
// title, summary }) to GITHUB_OUTPUT, and both checks to the step summary.
// Node's built-ins, and the runner's git and gh.

import { execFileSync } from "node:child_process"
import { appendFileSync } from "node:fs"
import { pathToFileURL } from "node:url"

import { approvedHead, guardrailsCheck } from "./classify.mjs"
import { testsCheck } from "./tests-check.mjs"

const git = (args, options = {}) =>
  execFileSync("git", ["-c", "core.hooksPath=/dev/null", ...args], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, ...options })

/** GitHub's REST API, through the runner's gh (GH_TOKEN, read-only). */
async function api(path) {
  return JSON.parse(execFileSync("gh", ["api", path], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }))
}

/** Every page of a list. */
async function apiList(path) {
  const out = []
  for (let page = 1; ; page++) {
    const items = await api(`${path}${path.includes("?") ? "&" : "?"}per_page=100&page=${page}`)
    out.push(...items)
    if (items.length < 100) return out
  }
}

/**
 * A package's registry URL. The name comes from the pull request's lockfile,
 * so it must be an npm name (lower case, at most one scope) before it goes
 * into a URL; anything else throws, which the check reports as a guardrail.
 */
export function registryUrl(name) {
  if (!/^(@[a-z0-9~-][a-z0-9._~-]*\/)?[a-z0-9~-][a-z0-9._~-]*$/.test(name) || name.length > 214) throw new Error("not an npm package name")
  return `https://registry.npmjs.org/${name.replaceAll("/", "%2f")}`
}

/** The registry's document for a package, cached for the run. */
const documents = new Map()
async function lookup(name) {
  if (!documents.has(name)) {
    documents.set(
      name,
      (async () => {
        const res = await fetch(registryUrl(name), { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(60_000) })
        if (!res.ok) throw new Error(`${res.status}`)
        return res.json()
      })(),
    )
  }
  return documents.get(name)
}

/** A file's text at a commit, or null. */
function reader(commit) {
  const cache = new Map()
  return (path) => {
    if (!cache.has(path)) {
      let text = null
      try {
        text = git(["cat-file", "blob", `${commit}:${path}`], { stdio: ["ignore", "pipe", "ignore"] })
      } catch {
        text = null
      }
      cache.set(path, text)
    }
    return cache.get(path)
  }
}

const paths = (commit) => git(["ls-tree", "-r", "-z", "--name-only", commit]).split("\0").filter(Boolean)

/**
 * The run's own commit and base, from its event, against the pull request as
 * the API has it now. A result is reported on the event's head commit, so it
 * must be computed for that commit: a re-run of an old run, or a push that
 * landed since, fails (re-running the latest run, or the new push's own run,
 * gives the result). Only a pull request into the default branch is checked.
 */
export function checkRun(pr, { headSha, baseRef, defaultBranch }) {
  if (!/^[0-9a-f]{40}$/.test(headSha ?? "")) throw new Error("no head commit for this run")
  if (!defaultBranch || baseRef !== defaultBranch || pr.base?.ref !== defaultBranch) {
    throw new Error(`this check runs only for a pull request into ${defaultBranch}`)
  }
  if (pr.head?.sha !== headSha) throw new Error(`the pull request's head is now ${pr.head?.sha}, not this run's ${headSha}: see its latest run`)
}

/**
 * The base branch's tip a merge commit merges `head` into, from
 * `git rev-list --parents -n 1`'s line: two parents, the second `head`.
 * Anything else (a checkout of another commit, a merge of another head)
 * throws.
 */
export function mergedTip(line, head) {
  const parents = String(line).trim().split(" ").slice(1)
  if (parents.length !== 2 || !parents.every((p) => /^[0-9a-f]{40}$/.test(p)) || parents[1] !== head) {
    throw new Error(`this run's checkout isn't the merge commit of ${head}`)
  }
  return parents[0]
}

/**
 * Paths that must resolve to the maintainer alone in the base's CODEOWNERS:
 * what the checks run and read, and a new file where they live (so a
 * directory's rule can't be dropped).
 */
export const SENTINELS = [
  ".github/CODEOWNERS",
  ".github/guardrails.json",
  ".github/workflows/guardrails.yml",
  ".github/workflows/new.yml",
  "scripts/guardrails/run.mjs",
  "scripts/guardrails/classify.mjs",
  "scripts/guardrails/deps.mjs",
  "scripts/guardrails/tests-check.mjs",
  "scripts/new.mjs",
  "scripts/ci/new.mjs",
  "scripts/release/new.mjs",
  ".github/actions/new/action.yml",
]

/** The checks main's ruleset requires once the setup's step 2 is in place. */
export const REQUIRED_CHECKS = ["guardrails-main", "tests-main"]

/** GitHub Actions' App: the only source main takes the checks from. */
export const ACTIONS_APP = 15368

/**
 * What keeps main's rules from enforcing CODEOWNERS where they rely on it:
 * `rules` is GitHub's list of the rules in force on the branch. Once they
 * require the checks, they must take them from GitHub Actions alone (a
 * commit status of the same name could be posted by anyone who may write
 * one), and require the code owner's review of the head as it is (a push
 * dismisses it). Until then the checks decide nothing that AGENTS.md's "Who
 * merges what" doesn't already, and there is no problem. It reads the
 * rules in force (rulesets) only, not classic branch protection nor who may
 * bypass them: the setup in docs/operations/guardrails.md covers those.
 */
export function rulesetProblems(rules) {
  const required = rules.filter((r) => r.type === "required_status_checks").flatMap((r) => r.parameters?.required_status_checks ?? [])
  const ours = required.filter((c) => REQUIRED_CHECKS.includes(c.context))
  if (!ours.length) return []
  const problems = ours.filter((c) => c.integration_id !== ACTIONS_APP).map((c) => `main's rules take ${c.context} from any source, not GitHub Actions alone`)
  const reviews = rules.filter((r) => r.type === "pull_request").map((r) => r.parameters ?? {})
  if (!reviews.some((p) => p.require_code_owner_review === true && p.dismiss_stale_reviews_on_push === true)) {
    problems.push("main's rules require the checks but not the code owner's review, with a push dismissing it")
  }
  return problems.map((p) => p.replace(/[\u0000-\u001f\u007f]/g, "?"))
}

/** CODEOWNERS' rules, in order: `[{ line, pattern, owners }]`. */
export function codeownersRules(text) {
  return String(text)
    .split("\n")
    .map((raw, i) => ({ line: i + 1, text: raw.trim() }))
    .filter(({ text }) => text && !text.startsWith("#"))
    .map(({ line, text }) => {
      const [pattern, ...rest] = text.split(/\s+/)
      // A comment may follow the owners (were GitHub to read it as owners,
      // its errors API would report them).
      const end = rest.findIndex((t) => t.startsWith("#"))
      return { line, pattern, owners: end === -1 ? rest : rest.slice(0, end) }
    })
}

/**
 * A CODEOWNERS pattern as a regular expression on a path, as GitHub reads
 * it (gitignore's syntax, without `!` or `[ ]`): a leading `/`, or a `/`
 * inside, anchors it at the root; a trailing `/` matches what is under a
 * directory; `*` and `?` stay within a name, `**` crosses them. A pattern
 * whose last name has no wildcard also matches what is under a directory
 * of that name; one with a wildcard there matches that level only
 * (GitHub's `docs/*` owns `docs/a.md`, not `docs/b/c.md`).
 */
export function codeownersPattern(pattern) {
  let p = pattern
  const dir = p.endsWith("/")
  if (dir) p = p.slice(0, -1)
  const anchored = p.includes("/")
  if (p.startsWith("/")) p = p.slice(1)
  const last = p.split("/").at(-1)
  const descends = dir || last === "**" || !/[*?]/.test(last)
  let re = ""
  for (let i = 0; i < p.length; i++) {
    const c = p[i]
    if (c === "*" && p[i + 1] === "*") {
      if (p[i + 2] === "/") {
        re += "(?:.*/)?"
        i += 2
      } else {
        re += ".*"
        i += 1
      }
    } else if (c === "*") re += "[^/]*"
    else if (c === "?") re += "[^/]"
    else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&")
  }
  return new RegExp(`${anchored ? "^" : "(?:^|/)"}${re}${dir ? "/" : descends ? "(?:$|/)" : "$"}`)
}

/** A path's owners: those of the last rule that matches it (none: `[]`). */
export function codeownersOf(rules, path) {
  let owners = []
  for (const rule of rules) if ((rule.re ??= codeownersPattern(rule.pattern)).test(path)) owners = rule.owners
  return owners
}

/**
 * What keeps the base's CODEOWNERS from holding the checks' own code:
 * `text` is the file at the base's tip (null if missing), `errors` the
 * errors GitHub's API reports in it. A rule names the maintainer alone or
 * no one (no one: the check decides there); another owner would share
 * their review. Each of SENTINELS must be the maintainer's.
 */
export function codeownersProblems(text, maintainer, errors = []) {
  if (text === null) return [".github/CODEOWNERS isn't on the base branch"]
  const problems = errors.map((e) => `GitHub reports an error in .github/CODEOWNERS, line ${e.line}: ${e.kind ?? e.message}`)
  const rules = codeownersRules(text)
  const mine = `@${maintainer}`
  for (const { line, pattern, owners } of rules) {
    if (owners.length && (owners.length !== 1 || owners[0] !== mine)) problems.push(`line ${line}, ${pattern}, names another owner than the maintainer`)
  }
  for (const path of SENTINELS) {
    const owners = codeownersOf(rules, path)
    if (owners.length !== 1 || owners[0] !== mine) problems.push(`${path} isn't the maintainer's`)
  }
  return problems.map((p) => p.replace(/[\u0000-\u001f\u007f]/g, "?"))
}

/**
 * The `guardrails` result once CODEOWNERS is checked: with a problem, the
 * pull request is a guardrail, whatever it changes.
 */
export function withCodeowners(result, problems, approved, head) {
  if (!problems.length) return result
  const sha = String(head).slice(0, 7)
  const summary = `CODEOWNERS on the base branch doesn't hold the checks' own code, so nothing is delivery:\n\n${problems.map((p) => `- ${p}`).join("\n")}\n\n${result.summary}`
  // A failure stays one (a refusal, a check that couldn't run, a guardrail
  // not approved): only a success needs the approval too.
  if (result.conclusion !== "success") return { ...result, summary }
  if (approved) return { conclusion: "success", title: `CODEOWNERS not in force; approved by the maintainer at ${sha}`, summary }
  return { conclusion: "failure", title: `CODEOWNERS not in force on the base: needs the maintainer's approving review of ${sha}`, summary }
}

/**
 * The `tests` check from its problems. A test removed on purpose (an SDK
 * major dropping deprecated names, a criterion retired, calls folded into
 * one `it.each`) passes with the maintainer's approving review of the head
 * commit, as a guardrail does.
 */
export function testsResult(problems, approved, head) {
  if (!problems.length) {
    return { conclusion: "success", title: "No test skipped, removed or missing a criterion", summary: "Compared with the base, statically (ADR 0028, decision 3)." }
  }
  const summary = problems.map((p) => `- ${p.replace(/[\u0000-\u001f\u007f]/g, " ")}`).join("\n")
  if (approved) return { conclusion: "success", title: `Fewer or skipped tests, approved by the maintainer at ${String(head).slice(0, 7)}`, summary }
  return { conclusion: "failure", title: `Fewer or skipped tests: needs the maintainer's approving review of ${String(head).slice(0, 7)}`, summary }
}

/**
 * git's `diff --raw -z --no-renames`: `[{ status, path, mode }]`, `mode` the
 * new one (000000 for a deletion), so a symlink or a submodule is seen.
 */
export function parseRawDiff(z) {
  const parts = z.split("\0")
  const out = []
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const m = /^:(\d{6}) (\d{6}) [0-9a-f]+ [0-9a-f]+ ([A-Z])\d*$/.exec(parts[i])
    if (!m) throw new Error("git's diff couldn't be read")
    out.push({ status: m[3], path: parts[i + 1], mode: m[2] })
  }
  return out
}

async function main() {
  const repo = process.env.GITHUB_REPOSITORY
  const arg = process.argv[2] ?? ""
  if (!/^\d+$/.test(arg)) throw new Error("Usage: node scripts/guardrails/run.mjs <pull request number>")
  const pr = await api(`/repos/${repo}/pulls/${arg}`)
  checkRun(pr, { headSha: process.env.HEAD_SHA, baseRef: process.env.BASE_REF, defaultBranch: process.env.DEFAULT_BRANCH })
  const head = process.env.HEAD_SHA
  const out = process.env.GITHUB_OUTPUT

  // This run's checkout is the merge commit of the head into the base
  // branch's tip its event saw. Its second parent must be this run's head,
  // and its first the tip now: a re-run after main moved on would read the
  // pull request with an older classifier, and miss what main guards since.
  // Updating the branch (a push) gives a fresh run.
  const tipSha = mergedTip(git(["rev-list", "--parents", "-n", "1", "HEAD"]), head)
  const current = (await api(`/repos/${repo}/git/ref/heads/${process.env.DEFAULT_BRANCH}`)).object.sha
  if (current !== tipSha) throw new Error(`${process.env.DEFAULT_BRANCH} is at ${current} now, not this run's ${tipSha}: update the branch for a fresh run`)

  const mergeBase = git(["merge-base", tipSha, head]).trim()
  const files = parseRawDiff(git(["diff", "--raw", "--no-abbrev", "--no-renames", "--no-ext-diff", "--no-textconv", "-z", mergeBase, head]))
  const read = { base: reader(mergeBase), head: reader(head) }
  const reviews = await apiList(`/repos/${repo}/pulls/${pr.number}/reviews`)
  // The base branch's, never the pull request's.
  const atTip = reader(tipSha)
  const config = JSON.parse(atTip(".github/guardrails.json") ?? "null")
  if (!config) throw new Error(".github/guardrails.json isn't on the base branch")
  const { errors } = await api(`/repos/${repo}/codeowners/errors?ref=${tipSha}`)
  const rules = await api(`/repos/${repo}/rules/branches/${encodeURIComponent(process.env.DEFAULT_BRANCH)}?per_page=100`)
  const owners = [...codeownersProblems(atTip(".github/CODEOWNERS"), config.maintainer, errors), ...rulesetProblems(rules)]

  let guardrails
  try {
    // The base branch's tip too: the pull request merges into it.
    const tip = { read: atTip, paths: paths(tipSha) }
    guardrails = await guardrailsCheck({ pr, reviews, files, read, basePaths: paths(mergeBase), tip, config, lookup })
  } catch (e) {
    guardrails = { conclusion: "failure", title: "The check couldn't run", summary: String(e.message) }
  }
  guardrails = withCodeowners(guardrails, owners, approvedHead(reviews, config.maintainer, head), head)
  const { problems } = testsCheck({ files, read, headPaths: paths(head) })
  const tests = testsResult(problems, approvedHead(reviews, config.maintainer, head), head)

  const result = { guardrails, tests }
  if (out) appendFileSync(out, `result=${Buffer.from(JSON.stringify(result)).toString("base64")}\n`)
  const summary = process.env.GITHUB_STEP_SUMMARY
  const text = Object.entries(result)
    .map(([name, r]) => `## ${name}: ${r.conclusion}\n\n**${r.title}**\n\n${r.summary}\n`)
    .join("\n")
  if (summary) appendFileSync(summary, `Pull request #${pr.number}, head ${head}\n\n${text}`)
  else console.log(text)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(`::error::${e.message}`)
    process.exit(1)
  })
}
