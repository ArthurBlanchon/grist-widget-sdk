#!/usr/bin/env node
// node scripts/guardrails/supply-chain.mjs
//
// ci.yml's `supply-chain` job (ADR 0034): in a checkout of a pull request's
// merge commit (first parent main's tip, second the pull request's head,
// HEAD_SHA), or of a commit pushed to main (PUSHED_SHA: the commit against
// its first parent, as it landed), whether the change weakens what protects an install (ADR 0006): an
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

let problems
let accepted = []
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
  // What its own pull request already raised was the maintainer's to merge
  // past the block, and did: only what nobody judged fails here.
  const number = git(["log", "-1", "--format=%s", self]).trim().match(/\(#(\d+)\)$/)?.[1]
  if (problems.length && number) {
    git(["fetch", "--quiet", "--no-tags", "origin", `refs/pull/${number}/head`])
    const prHead = git(["rev-parse", "FETCH_HEAD"]).trim()
    const raised = new Set(await judge(git(["merge-base", parent, prHead]).trim(), prHead, parent))
    accepted = problems.filter((p) => raised.has(p))
    problems = problems.filter((p) => !raised.has(p))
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
  (accepted.length ? `\nIts pull request raised these, and the maintainer merged past them:\n\n${list(accepted)}\n` : "")
console.log(text)
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## supply-chain\n\n${text}`)
if (problems.length) {
  for (const p of problems) console.log(`::error title=supply-chain::${p.replace(/[\r\n]+/g, " ")}`)
  process.exit(1)
}
