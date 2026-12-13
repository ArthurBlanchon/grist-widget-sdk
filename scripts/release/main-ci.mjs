#!/usr/bin/env node
// A release only from a green `main` (ADR 0034): `plan` in release.yml and
// publish.yml runs this, and stops the run unless `main`'s `ci` run for the
// push of the commit released concluded `success`. On `main`, ci runs every
// check, the real Grist and the smokes included, so this is what makes
// "release only from a green main" a guarantee rather than a step.
//
// The run is the newest `ci` run whose head is the commit and whose event is
// `push`; GitHub reports its latest attempt, so a re-run that went green
// counts. Still running: the launch was early, and is refused.
//
// Usage: node scripts/release/main-ci.mjs <sha>   (GITHUB_REPOSITORY, GH_TOKEN; gh)
// Prints the run's link, and adds a line to $GITHUB_STEP_SUMMARY when set.
// Node's built-ins only.

import { execFileSync } from "node:child_process"
import { appendFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

/** The workflow whose run on `main` must be green. */
export const CI_WORKFLOW = "ci.yml"

/** The newest `ci` run for the push of `sha`, from a list of workflow runs; null if none. */
export function pushRun(runs, sha) {
  return (
    (runs ?? [])
      .filter((r) => r.head_sha === sha && r.event === "push" && String(r.path ?? CI_WORKFLOW).replace(/@.*$/, "").endsWith(CI_WORKFLOW))
      .sort((a, b) => Number(b.run_number ?? b.id) - Number(a.run_number ?? a.id))[0] ?? null
  )
}

/** `{ ok, message }`: whether `run` (pushRun's) lets a release launch at `sha`. */
export function ciVerdict(run, sha) {
  if (!run) return { ok: false, message: `no ci run for the push of ${sha} to main: wait for main's ci at this commit, then launch again` }
  const attempt = run.run_attempt > 1 ? `, attempt ${run.run_attempt}` : ""
  if (run.status !== "completed") {
    return { ok: false, message: `main's ci at this commit is ${run.status} (${run.html_url}): wait for main's ci at this commit, then launch again` }
  }
  if (run.conclusion !== "success") {
    return { ok: false, message: `main's ci at this commit concluded ${run.conclusion}${attempt} (${run.html_url}): fix or revert on main; a release runs only from a green main` }
  }
  return { ok: true, message: `main's ci at this commit: green${attempt} (${run.html_url})` }
}

/** The `ci` runs for the push of `sha` to main, through `gh api` (`api` is injectable). */
export function findCiRun(repo, sha, api = ghApi) {
  const runs = api(`repos/${repo}/actions/workflows/${CI_WORKFLOW}/runs?head_sha=${sha}&event=push&branch=main&per_page=100`).workflow_runs
  return pushRun(runs, sha)
}

/** `gh api <path>`, parsed. */
export function ghApi(path) {
  return JSON.parse(execFileSync("gh", ["api", path], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 }))
}

function main() {
  const sha = process.argv[2]
  const repo = process.env.GITHUB_REPOSITORY
  if (!/^[0-9a-f]{40}$/.test(sha ?? "") || !repo) {
    console.error("Usage: GITHUB_REPOSITORY=<owner/repo> node scripts/release/main-ci.mjs <40-hex sha>")
    process.exit(2)
  }
  const { ok, message } = ciVerdict(findCiRun(repo, sha), sha)
  console.log(ok ? message : `::error::${message}`)
  if (ok && process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${message.replace(/\((https:[^)]+)\)$/, "([run]($1))")}\n`)
  if (!ok) process.exit(1)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
