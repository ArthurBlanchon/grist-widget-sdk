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
const pushed = process.env.PUSHED_SHA
let tipSha, head, mergeBase
if (pushed) {
  // A commit on main, judged as it landed against its first parent (main
  // merges squash only, so a push is one commit): without `strict`, its
  // pull request was judged against an older main. A pull request the
  // maintainer merged past the block stays red here too, by their decision
  // (guardrails.md): nothing tells it apart that a branch couldn't fake.
  if (self !== pushed || parents.length < 1) {
    console.error("::error::this checkout isn't the pushed commit")
    process.exit(1)
  }
  ;[tipSha] = parents
  head = self
  mergeBase = tipSha
} else {
  if (parents.length !== 2 || (process.env.HEAD_SHA && parents[1] !== process.env.HEAD_SHA)) {
    console.error("::error::this checkout isn't the pull request's merge commit")
    process.exit(1)
  }
  ;[tipSha, head] = parents
  mergeBase = git(["merge-base", tipSha, head]).trim()
}
const files = parseRawDiff(git(["diff", "--raw", "--no-abbrev", "--no-renames", "--no-ext-diff", "--no-textconv", "-z", mergeBase, head]))
const read = { base: reader(mergeBase), head: reader(head) }
const tip = { read: reader(tipSha) }

const problems = await supplyChainProblems({ files, read, tip, lookup })
const text = problems.length
  ? `It weakens what protects an install (ADR 0006); only the maintainer merges it:\n\n${problems.map((p) => `- ${p}`).join("\n")}\n`
  : "Nothing in this change weakens what protects an install.\n"
console.log(text)
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## supply-chain\n\n${text}`)
if (problems.length) {
  for (const p of problems) console.log(`::error title=supply-chain::${p.replace(/[\r\n]+/g, " ")}`)
  process.exit(1)
}
