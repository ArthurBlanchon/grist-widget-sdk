#!/usr/bin/env node
// node scripts/guardrails/supply-chain.mjs
//
// ci.yml's `supply-chain` job (ADR 0034): in a checkout of a pull request's
// merge commit (first parent main's tip, second the pull request's head),
// whether the change weakens what protects an install (ADR 0031, decision
// 4): an `.npmrc`, a pnpmfile, `.githooks/`, `minimumReleaseAge` lowered or
// a package let past it, a lifecycle script or a build allowed, a lockfile
// the registry doesn't vouch for. Each such line fails the job; only the
// maintainer merges past it, with the ruleset's bypass. It reads the change
// as data (`git cat-file`) and the registry, and installs, builds and runs
// none of it. ci.yml runs it as main's tip has it, never the pull
// request's. Node's built-ins, and the runner's git.

import { execFileSync } from "node:child_process"
import { appendFileSync } from "node:fs"

import { supplyChainProblems } from "./classify.mjs"
import { lookup, parseRawDiff, paths, reader } from "./run.mjs"

const git = (args) => execFileSync("git", ["-c", "core.hooksPath=/dev/null", ...args], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 })

const parents = git(["rev-list", "--parents", "-n", "1", "HEAD"]).trim().split(" ").slice(1)
if (parents.length !== 2 || (process.env.HEAD_SHA && parents[1] !== process.env.HEAD_SHA)) {
  console.error("::error::this checkout isn't the pull request's merge commit")
  process.exit(1)
}
const [tipSha, head] = parents
const mergeBase = git(["merge-base", tipSha, head]).trim()
const files = parseRawDiff(git(["diff", "--raw", "--no-abbrev", "--no-renames", "--no-ext-diff", "--no-textconv", "-z", mergeBase, head]))
const read = { base: reader(mergeBase), head: reader(head) }
const tip = { read: reader(tipSha), paths: paths(tipSha) }

const problems = await supplyChainProblems({ files, read, basePaths: paths(mergeBase), tip, lookup })
const text = problems.length
  ? `It weakens what protects an install (ADR 0031, decision 4); only the maintainer merges it:\n\n${problems.map((p) => `- ${p}`).join("\n")}\n`
  : "Nothing in this change weakens what protects an install.\n"
console.log(text)
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## supply-chain\n\n${text}`)
if (problems.length) {
  for (const p of problems) console.log(`::error title=supply-chain::${p.replace(/[\r\n]+/g, " ")}`)
  process.exit(1)
}
