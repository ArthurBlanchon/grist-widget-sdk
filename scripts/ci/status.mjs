#!/usr/bin/env node
// pnpm status (node scripts/ci/status.mjs)
//
// A session's first view of the repository (ADR 0034): `main` and its last
// runs, a release merged and not launched yet, the open pull requests and
// issues, the widgets not released, `pnpm audit`. The SessionStart hook in
// .claude/settings.json prints it into each session (`--hook`: never fails,
// a part it can't read says so).
//
// It only reads: `git fetch origin main`, GitHub's REST API through `gh api`
// (read-only calls), `pnpm audit`. Node's built-ins only, so it runs before
// `pnpm install`.

import { execFile } from "node:child_process"
import { fileURLToPath, pathToFileURL } from "node:url"
import { promisify } from "node:util"

const run = promisify(execFile)
const root = fileURLToPath(new URL("../..", import.meta.url))

/** The repository's `owner/name`, from origin's URL (a proxy's included), or GITHUB_REPOSITORY. */
export function repoFrom(url, env = process.env) {
  const m = /[/:]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec(String(url ?? "").trim())
  return m ? `${m[1]}/${m[2]}` : env.GITHUB_REPOSITORY || null
}

/**
 * What a release commit raised, from the versions before and after it:
 * `{ site, packages: [name], widgets: [slug] }`.
 */
export function raised(before, after) {
  const up = (k) => after[k] !== undefined && after[k] !== before[k]
  return {
    site: up("apps/www"),
    packages: Object.keys(after).filter((k) => k.startsWith("packages/") && up(k)),
    widgets: Object.keys(after).filter((k) => k.startsWith("widgets/") && up(k)).map((k) => k.slice("widgets/".length)),
  }
}

/**
 * What the last release commit still waits for: the runs that release it
 * (`Publish` for the site, which carries the widgets; `release` for a
 * published package), from the runs at that commit. Empty when released.
 */
export function releaseWaits(what, runs) {
  const ok = (name) => runs.some((r) => r.name === name && r.conclusion === "success")
  const waits = []
  // publish.yml at a commit that leaves the site's version is green and
  // publishes nothing: only a raise of the site releases its widgets.
  if (what.site && !ok("Publish")) waits.push("the publication (publish.yml)")
  if (!what.site && what.widgets.length) waits.push(`a publication raising the site's version, for ${what.widgets.join(", ")}`)
  if (what.packages.length && !ok("release")) waits.push(`the npm release (release.yml) of ${what.packages.join(", ")}`)
  return waits
}

/** The latest run of each workflow on main, newest first in `runs`: those not green. */
export function redRuns(runs) {
  const seen = new Set()
  const out = []
  for (const r of runs) {
    if (seen.has(r.name)) continue
    seen.add(r.name)
    if (r.status === "completed" && !["success", "skipped", "neutral"].includes(r.conclusion)) out.push(r)
  }
  return out
}

/** `{ slug: [version] }` from a recursive listing of widgets-dist. */
export function distVersions(tree) {
  const out = {}
  for (const e of tree) {
    const m = /^([a-z0-9-]+)\/(\d+\.\d+\.\d+)$/.exec(e.path)
    if (e.type === "tree" && m) (out[m[1]] ??= []).push(m[2])
  }
  return out
}

/** `pnpm audit --json`'s advisories, one line each, most severe first. */
export function auditLines(json) {
  const order = ["critical", "high", "moderate", "low", "info"]
  return Object.values(json?.advisories ?? {})
    .sort((a, b) => order.indexOf(a.severity) - order.indexOf(b.severity))
    .map((a) => `${a.severity}: ${a.module_name} ${a.vulnerable_versions} (${a.title}; patched ${a.patched_versions || "none"}) ${a.url ?? ""}`.trim())
}

async function sh(cmd, args, { timeout = 20_000 } = {}) {
  const { stdout } = await run(cmd, args, { cwd: root, timeout, maxBuffer: 64 * 1024 * 1024, env: { ...process.env, GH_PAGER: "", NO_COLOR: "1" } })
  return stdout
}
const git = (...args) => sh("git", ["-c", "core.hooksPath=/dev/null", ...args])
const api = async (path) => JSON.parse(await sh("gh", ["api", "-H", "Accept: application/vnd.github+json", path]))
const firstLine = (s) => String(s).split("\n")[0]

/** Each part as lines, or the reason it couldn't be read. */
async function part(title, fn) {
  try {
    const lines = await fn()
    return [`**${title}**`, ...(lines.length ? lines : ["- nothing"])]
  } catch (err) {
    return [`**${title}**`, `- unavailable: ${firstLine(err.stderr || err.message).slice(0, 200)}`]
  }
}

function versionsAt(rev) {
  return git("ls-tree", "-r", "--name-only", rev, "--", "apps/www/package.json", "packages", "widgets").then(async (out) => {
    const files = out.split("\n").filter((f) => /^(apps\/www|packages\/[^/]+|widgets\/[^_/][^/]*)\/package\.json$/.test(f))
    const out2 = {}
    for (const f of files) {
      const pkg = JSON.parse(await git("show", `${rev}:${f}`))
      if (f.startsWith("packages/") && pkg.private) continue
      out2[f.slice(0, -"/package.json".length)] = pkg.version
    }
    return out2
  })
}

async function main() {
  const hook = process.argv.includes("--hook")
  const repo = repoFrom(await git("remote", "get-url", "origin").catch(() => ""))
  let fetched = true
  await git("fetch", "-q", "origin", "main").catch(() => (fetched = false))
  const R = `repos/${repo}`

  const parts = await Promise.all([
    part("main", async () => {
      const tip = (await git("log", "-1", "--format=%H %s", "origin/main")).trim()
      const [sha, ...subject] = tip.split(" ")
      const runs = (await api(`${R}/actions/runs?branch=main&per_page=40`)).workflow_runs
      const atTip = runs.filter((r) => r.head_sha === sha)
      const ci = atTip.find((r) => r.name === "ci" && r.event === "push")
      const lines = [`- ${sha.slice(0, 7)} ${subject.join(" ")}${fetched ? "" : " (not fetched: the local origin/main)"}; its ci: ${ci ? (ci.conclusion ?? ci.status) : "no run"}`]
      for (const r of redRuns(runs)) lines.push(`- red: ${r.name} (${r.event}) at ${r.head_sha.slice(0, 7)}: ${r.conclusion} ${r.html_url}`)
      return lines
    }),
    part("Release", async () => {
      const sha = (await git("log", "origin/main", "--first-parent", "-1", "--format=%H", "-G\"version\":", "--", "apps/www/package.json", "widgets/*/package.json", "packages/*/package.json")).trim()
      if (!sha) return []
      const what = raised(await versionsAt(`${sha}^1`), await versionsAt(sha))
      const runs = (await api(`${R}/actions/runs?head_sha=${sha}&per_page=50`)).workflow_runs
      const waits = releaseWaits(what, runs)
      const subject = firstLine(await git("log", "-1", "--format=%s", sha))
      if (!waits.length) return [`- the last one, ${sha.slice(0, 7)} ${subject}: released`]
      return [`- ${sha.slice(0, 7)} ${subject} waits for ${waits.join(", and ")}: the maintainer launches it at that commit; merge nothing into main until it ran`]
    }),
    part("Pull requests", async () => {
      const prs = await api(`${R}/pulls?state=open&per_page=50`)
      return Promise.all(
        prs.map(async (p) => {
          const gate = (await api(`${R}/commits/${p.head.sha}/check-runs?check_name=gate`).catch(() => null))?.check_runs?.[0]
          const state = gate ? (gate.conclusion ?? gate.status) : "no gate"
          return `- #${p.number} ${p.title} (${p.user.login}${p.draft ? ", draft" : ""}): gate ${state}`
        }),
      )
    }),
    part("Issues", async () => {
      const issues = (await api(`${R}/issues?state=open&per_page=100`)).filter((i) => !i.pull_request)
      return issues.map((i) => `- #${i.number} ${i.title}${i.labels.length ? ` [${i.labels.map((l) => l.name).join(", ")}]` : ""}`)
    }),
    part("Widgets", async () => {
      const { tree, truncated } = await api(`${R}/git/trees/widgets-dist?recursive=1`)
      const released = distVersions(tree)
      const declared = await versionsAt("origin/main")
      const lines = []
      const changed = []
      for (const [key, version] of Object.entries(declared)) {
        if (!key.startsWith("widgets/")) continue
        const slug = key.slice("widgets/".length)
        if (!(released[slug] ?? []).includes(version)) {
          lines.push(`- ${slug}@${version}: not on widgets-dist (a publication releases it)`)
          continue
        }
        const raisedAt = (await git("log", "origin/main", "-1", "--format=%H", "-G\"version\":", "--", `${key}/package.json`)).trim()
        const since = raisedAt && Number((await git("rev-list", "--count", `${raisedAt}..origin/main`, "--", key, "widgets/_shared", "packages/core/src")).trim())
        if (since) changed.push(`${slug} (${since})`)
      }
      if (changed.length) {
        lines.push(`- commits since their version was raised, in them, \`_shared\` or the SDK (the release-widgets skill compares the builds): ${changed.join(", ")}`)
      }
      if (truncated) lines.push("- widgets-dist's listing was truncated: the list above may miss some")
      return lines
    }),
    part("pnpm audit", async () => {
      let out
      try {
        out = await sh("pnpm", ["audit", "--json"], { timeout: 30_000 })
      } catch (err) {
        // pnpm audit exits 1 when it finds something: its output is still the report.
        if (!err.stdout) throw err
        out = err.stdout
      }
      const lines = auditLines(JSON.parse(out))
      return lines.length ? lines.map((l) => `- ${l}`) : ["- no known vulnerability"]
    }),
    part("This checkout", async () => {
      const branch = (await git("rev-parse", "--abbrev-ref", "HEAD")).trim()
      const dirty = (await git("status", "--porcelain")).split("\n").filter(Boolean).length
      const behind = fetched ? Number((await git("rev-list", "--count", "HEAD..origin/main")).trim()) : null
      return [`- ${branch}${dirty ? `, ${dirty} file(s) changed` : ""}${behind ? `, ${behind} commit(s) behind origin/main` : ""}`]
    }),
  ])

  const text = [`## Repository status (${repo ?? "unknown repository"}, ${new Date().toISOString().slice(0, 16)}Z)`, "", ...parts.flatMap((p) => [...p, ""])].join("\n")
  console.log(text.trimEnd())
  if (!hook && parts.some((p) => p.some((l) => l.startsWith("- unavailable")))) process.exitCode = 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.log(`## Repository status\n\n- unavailable: ${firstLine(err.message)}`)
    if (!process.argv.includes("--hook")) process.exitCode = 1
  })
}
