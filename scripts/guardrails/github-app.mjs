#!/usr/bin/env node
// node scripts/guardrails/github-app.mjs token <permission>=<level>...
//
// A GitHub App's installation token, for this repository only, with only the
// permissions named (ADR 0028, decision 1: the check App and the release App,
// whose keys only main's check and release jobs hold). Reads APP_ID, APP_KEY
// (the App's private key, PEM) and GITHUB_REPOSITORY; masks the token and
// writes it as the step's `token` output. No action of a third party holds
// the key: Node's built-ins only (scripts/ci/credential-jobs.mjs).

import { createSign } from "node:crypto"
import { appendFileSync } from "node:fs"
import { pathToFileURL } from "node:url"

const API = "https://api.github.com"
const b64url = (data) => Buffer.from(data).toString("base64url")

/** The App's JWT, valid for nine minutes (GitHub allows ten), backdated a minute for clock drift. */
export function appJwt(appId, key, now = Date.now()) {
  if (!/^\d+$/.test(String(appId))) throw new Error("APP_ID is not a number")
  const iat = Math.floor(now / 1000) - 60
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))
  const body = b64url(JSON.stringify({ iat, exp: iat + 540, iss: String(appId) }))
  const signature = createSign("RSA-SHA256").update(`${head}.${body}`).sign(key, "base64url")
  return `${head}.${body}.${signature}`
}

/** `{ checks: "write" }` from `["checks=write"]`. */
export function parsePermissions(args) {
  const out = {}
  for (const arg of args) {
    const m = /^([a-z_]+)=(read|write)$/.exec(arg)
    if (!m) throw new Error(`not a permission: ${arg}`)
    out[m[1]] = m[2]
  }
  if (!Object.keys(out).length) throw new Error("name at least one permission")
  return out
}

/** An installation token for `repo` ("owner/name") only, with `permissions` only. */
export async function installationToken({ appId, key, repo, permissions, fetch = globalThis.fetch }) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo ?? "")) throw new Error("GITHUB_REPOSITORY is not owner/name")
  const headers = { Authorization: `Bearer ${appJwt(appId, key)}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" }
  const installation = await fetch(`${API}/repos/${repo}/installation`, { headers })
  if (!installation.ok) throw new Error(`the App isn't installed on ${repo} (${installation.status})`)
  const { id } = await installation.json()
  const res = await fetch(`${API}/app/installations/${id}/access_tokens`, {
    method: "POST",
    headers,
    body: JSON.stringify({ repositories: [repo.split("/")[1]], permissions }),
  })
  if (!res.ok) throw new Error(`no installation token (${res.status})`)
  const { token } = await res.json()
  if (typeof token !== "string" || !token) throw new Error("no installation token in GitHub's answer")
  return token
}

async function main() {
  const [command, ...rest] = process.argv.slice(2)
  if (command !== "token") {
    console.error("Usage: node scripts/guardrails/github-app.mjs token <permission>=<read|write>...")
    process.exit(2)
  }
  const token = await installationToken({
    appId: process.env.APP_ID,
    key: process.env.APP_KEY,
    repo: process.env.GITHUB_REPOSITORY,
    permissions: parsePermissions(rest),
  })
  console.log(`::add-mask::${token}`)
  appendFileSync(process.env.GITHUB_OUTPUT, `token=${token}\n`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => {
    console.error(`::error::${e.message}`)
    process.exit(1)
  })
}
