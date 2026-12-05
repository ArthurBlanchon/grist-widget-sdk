#!/usr/bin/env node
// node scripts/guardrails/run.mjs <pull request number | head commit>
//
// Computes the `guardrails` and `tests` checks of a pull request (ADR 0028,
// decision 3), from the base branch's checkout this runs in. It reads the
// pull request as data: its metadata and reviews from GitHub's API (gh,
// with a read-only GH_TOKEN), its commits fetched as git objects and
// read with `git cat-file`, never checked out, and the registry for the
// packages its lockfile adds. It runs none of the pull request.
//
// Writes `head` (the commit) and `result` (base64 JSON: { guardrails, tests },
// each { conclusion, title, summary }) to GITHUB_OUTPUT, and both checks to
// the step summary. Nothing to compute (a commit that is no pull request's
// head any more) writes no `head`. Node's built-ins only.

import { execFileSync } from "node:child_process"
import { appendFileSync, readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"

import { guardrailsCheck } from "./classify.mjs"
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

/** `[{ status, path }]`, renames as a deletion and an addition. */
export function parseNameStatus(z) {
  const parts = z.split("\0").filter(Boolean)
  const out = []
  for (let i = 0; i + 1 < parts.length; i += 2) out.push({ status: parts[i][0], path: parts[i + 1] })
  return out
}

/** The pull request whose head `sha` is, if one is open. */
async function pullForHead(repo, sha) {
  const pulls = await api(`/repos/${repo}/commits/${sha}/pulls`)
  return pulls.find((p) => p.state === "open" && p.head?.sha === sha) ?? null
}

async function main() {
  const repo = process.env.GITHUB_REPOSITORY
  const arg = process.argv[2] ?? ""
  let pr
  if (/^\d+$/.test(arg)) pr = await api(`/repos/${repo}/pulls/${arg}`)
  else if (/^[0-9a-f]{40}$/.test(arg)) pr = await pullForHead(repo, arg)
  else throw new Error("Usage: node scripts/guardrails/run.mjs <pull request number | head commit>")
  if (!pr || pr.state !== "open") {
    console.log("No open pull request to check.")
    return
  }
  const head = pr.head.sha
  const out = process.env.GITHUB_OUTPUT
  if (out) appendFileSync(out, `head=${head}\n`)

  // The pull request's commits, as objects only.
  git(["fetch", "--no-tags", "--quiet", "origin", head, pr.base.sha])
  const mergeBase = git(["merge-base", pr.base.sha, head]).trim()
  const files = parseNameStatus(git(["diff", "--name-status", "--no-renames", "--no-ext-diff", "--no-textconv", "-z", mergeBase, head]))
  const read = { base: reader(mergeBase), head: reader(head) }
  const reviews = await apiList(`/repos/${repo}/pulls/${pr.number}/reviews`)
  const config = JSON.parse(readFileSync(".github/guardrails.json", "utf8"))

  let guardrails
  try {
    guardrails = await guardrailsCheck({ pr, reviews, files, read, basePaths: paths(mergeBase), config, lookup })
  } catch (e) {
    guardrails = { conclusion: "failure", title: "The check couldn't run", summary: String(e.message) }
  }
  const { problems } = testsCheck({ files, read, headPaths: paths(head) })
  const tests = problems.length
    ? { conclusion: "failure", title: "Fewer or skipped tests", summary: problems.map((p) => `- ${p.replace(/[\r\n]/g, " ")}`).join("\n") }
    : { conclusion: "success", title: "No test skipped, removed or missing a criterion", summary: "Compared with the base, statically (ADR 0028, decision 3)." }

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
