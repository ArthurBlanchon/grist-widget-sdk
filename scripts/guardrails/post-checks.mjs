#!/usr/bin/env node
// node scripts/guardrails/post-checks.mjs
//
// Posts the `guardrails` and `tests` check runs on a pull request's head
// commit, as the check App (ADR 0028, decision 1). It runs in the job that
// holds the App's key, so it reads what the job that computed them handed
// on as data, checks its shape, and runs nothing else. A result missing or
// malformed is posted as a failure: the checks fail closed.
//
// Reads HEAD_SHA, RESULT (the computing job's output, base64 JSON), APP_ID,
// APP_KEY and GITHUB_REPOSITORY. Node's built-ins only
// (scripts/ci/credential-jobs.mjs).

import { pathToFileURL } from "node:url"

import { installationToken } from "./github-app.mjs"

export const CHECKS = ["guardrails", "tests"]
const CONCLUSIONS = new Set(["success", "failure", "action_required"])

/** The check runs to post, from the computing job's output: `[{ name, conclusion, title, summary }]`. */
export function checkRuns(encoded) {
  let result = null
  try {
    result = JSON.parse(Buffer.from(encoded ?? "", "base64").toString("utf8"))
  } catch {
    result = null
  }
  return CHECKS.map((name) => {
    const r = result?.[name]
    const valid = r && CONCLUSIONS.has(r.conclusion) && typeof r.title === "string" && typeof r.summary === "string"
    if (!valid) return { name, conclusion: "failure", title: "The check couldn't run", summary: "Its result is missing or malformed: see the workflow run. It fails closed." }
    return { name, conclusion: r.conclusion, title: r.title.slice(0, 200), summary: r.summary.slice(0, 60_000) }
  })
}

async function main() {
  const head = process.env.HEAD_SHA ?? ""
  if (!/^[0-9a-f]{40}$/.test(head)) throw new Error("HEAD_SHA is not a commit")
  const repo = process.env.GITHUB_REPOSITORY
  const token = await installationToken({ appId: process.env.APP_ID, key: process.env.APP_KEY, repo, permissions: { checks: "write" } })
  const details = `${process.env.GITHUB_SERVER_URL}/${repo}/actions/runs/${process.env.GITHUB_RUN_ID}`
  for (const run of checkRuns(process.env.RESULT)) {
    const res = await fetch(`https://api.github.com/repos/${repo}/check-runs`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
      body: JSON.stringify({
        name: run.name,
        head_sha: head,
        status: "completed",
        conclusion: run.conclusion,
        details_url: details,
        output: { title: run.title, summary: run.summary },
      }),
    })
    if (!res.ok) throw new Error(`posting ${run.name} failed (${res.status})`)
    console.log(`${run.name}: ${run.conclusion}, ${run.title}`)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(`::error::${e.message}`)
    process.exit(1)
  })
}
