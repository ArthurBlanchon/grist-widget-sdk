#!/usr/bin/env node
// node scripts/guardrails/supply-chain.mjs
//
// ci.yml's `supply-chain` job (ADR 0034): in a checkout of a pull request's
// merge commit (first parent main's tip, second the pull request's head,
// HEAD_SHA), or of a commit pushed to main (PUSHED_SHA: the commit against
// its first parent, as it landed; passed only when the maintainer merged
// its pull request past a failed supply-chain, which GitHub's API tells,
// with GH_TOKEN), whether the change weakens what protects an install (ADR 0006): an
// `.npmrc`, a pnpmfile, `.githooks/`, `minimumReleaseAge` lowered or a
// package let past it, a lifecycle script or a build allowed, a lockfile
// the registry doesn't vouch for (install.mjs). Each such line fails the job; only the
// maintainer merges past it, with the ruleset's bypass. It reads the change
// as data (`git cat-file`) and the registry, and installs, builds and runs
// none of it. ci.yml runs it as main's tip has it, never the pull
// request's. Node's built-ins, and the runner's git.

import { execFileSync } from "node:child_process"
import { appendFileSync } from "node:fs"

import { lookup, parseRawDiff, reader, supplyChainProblems } from "./install.mjs"

const git = (args) => execFileSync("git", ["-c", "core.hooksPath=/dev/null", ...args], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 })

const [self, ...parents] = git(["rev-list", "--parents", "-n", "1", "HEAD"]).trim().split(" ")
const diff = (from, to) => parseRawDiff(git(["diff", "--raw", "--no-abbrev", "--no-renames", "--no-ext-diff", "--no-textconv", "-z", from, to]))
/** What the change from `base` to `head` weakens, by the checker at `tipSha`. */
const judge = (base, head, tipSha) => supplyChainProblems({ files: diff(base, head), read: { base: reader(base), head: reader(head) }, tip: { read: reader(tipSha) }, lookup })

/** GitHub's REST API, read-only, with the job's token: data, never instructions. */
async function api(path) {
  const base = process.env.GITHUB_API_URL || "https://api.github.com"
  const res = await fetch(`${base}/repos/${process.env.GITHUB_REPOSITORY}/${path}`, {
    headers: { accept: "application/vnd.github+json", authorization: `Bearer ${process.env.GH_TOKEN}` },
  })
  if (!res.ok) throw new Error(`GitHub answered ${res.status} for ${path}`)
  return res.json()
}

/**
 * The pull request merged as `sha`, when its own `supply-chain` had failed
 * at its head: then only the maintainer merged it, past the block, with the
 * ruleset's bypass (gate requires supply-chain). Its findings were theirs to
 * accept; a pull request merged green gets none of this.
 */
async function mergedPastTheBlock(sha) {
  const pr = (await api(`commits/${sha}/pulls`)).find((p) => p.merge_commit_sha === sha)
  if (!pr) return null
  const { check_runs: runs } = await api(`commits/${pr.head.sha}/check-runs?check_name=supply-chain&filter=latest`)
  return runs.some((r) => r.app?.slug === "github-actions" && r.conclusion === "failure") ? pr.number : null
}

let problems
let accepted = []
let bypass = null
const pushed = process.env.PUSHED_SHA
if (pushed) {
  // A commit on main, judged as it landed against its first parent (main
  // merges squash only, so a push is one commit): without `strict`, its
  // pull request was judged against an older main (guardrails.md).
  if (self !== pushed || parents.length < 1) {
    console.error("::error::this checkout isn't the pushed commit")
    process.exit(1)
  }
  const [parent] = parents
  problems = await judge(parent, self, parent)
  if (problems.length) {
    const pr = await mergedPastTheBlock(self).catch((e) => {
      console.error(`::error::couldn't tell whether the maintainer merged this past supply-chain: ${e.message}`)
      process.exit(1)
    })
    if (pr) {
      bypass = pr
      accepted = problems
      problems = []
    }
  }
} else {
  if (parents.length !== 2 || (process.env.HEAD_SHA && parents[1] !== process.env.HEAD_SHA)) {
    console.error("::error::this checkout isn't the pull request's merge commit")
    process.exit(1)
  }
  const [tipSha, head] = parents
  problems = await judge(git(["merge-base", tipSha, head]).trim(), head, tipSha)
}

const list = (ps) => ps.map((p) => `- ${p}`).join("\n")
const text =
  (problems.length
    ? `It weakens what protects an install (ADR 0006); only the maintainer merges it:\n\n${list(problems)}\n`
    : "Nothing in this change weakens what protects an install.\n") +
  (bypass ? `\nThe maintainer merged #${bypass} past supply-chain, which had failed on it; as it landed:\n\n${list(accepted)}\n` : "")
console.log(text)
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## supply-chain\n\n${text}`)
if (problems.length) {
  for (const p of problems) console.log(`::error title=supply-chain::${p.replace(/[\r\n]+/g, " ")}`)
  process.exit(1)
}
