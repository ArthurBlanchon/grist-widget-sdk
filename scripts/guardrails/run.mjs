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
// lockfile adds. It installs, builds and runs none of it. What runs is this
// directory, as the merge commit has it: a pull request that changes it
// needs the maintainer's review (.github/CODEOWNERS), and
// `.github/guardrails.json` is read from the base branch's tip.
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
  const config = JSON.parse(reader(tipSha)(".github/guardrails.json") ?? "null")
  if (!config) throw new Error(".github/guardrails.json isn't on the base branch")

  let guardrails
  try {
    // The base branch's tip too: the pull request merges into it.
    const tip = { read: reader(tipSha), paths: paths(tipSha) }
    guardrails = await guardrailsCheck({ pr, reviews, files, read, basePaths: paths(mergeBase), tip, config, lookup })
  } catch (e) {
    guardrails = { conclusion: "failure", title: "The check couldn't run", summary: String(e.message) }
  }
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
