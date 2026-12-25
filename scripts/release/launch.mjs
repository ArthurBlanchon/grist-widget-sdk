#!/usr/bin/env node
// Which commit a release may launch at (ADR 0034): `plan` in publish.yml and
// release.yml runs this first, so that merging goes on while a release waits
// for its launch.
//
//   node scripts/release/launch.mjs site|npm <sha> <the run's commit>
//
// A dispatched run is main's tip's: its workflow file, and the commit npm's
// provenance names. `sha`, the commit the release review read, may be older
// than it, on main's first-parent line, only if:
//   - what the run executes is what the review read: its workflow and the
//     scripts it calls (RUNS) are the same at both commits;
//   - site: publish.yml builds and publishes `sha` itself. No version `sha`
//     declares was lowered on main since (a refused publication, or a
//     widget taken back, is reverted), and the site published isn't newer;
//   - npm: release.yml builds, proves and tags the run's own commit, so
//     what publish-build reads is the same at both: nothing changed but in
//     OUTSIDE_PACKAGES, where a package.json (`pnpm install` reads each
//     workspace's) changed its version only.
// Whatever it can't read or compute (a shallow clone, a missing commit, a
// diff that fails) refuses the launch. Node's built-ins only; git and gh.

import { execFileSync } from "node:child_process"
import { appendFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import { isAbove, SITE_MANIFEST } from "../site/publication-check.mjs"
import { ghApi } from "./main-ci.mjs"

/** What each run executes of the repository's, besides what it builds (launch.test.mjs reads the workflows for it). */
export const RUNS = {
  site: [
    ".github/workflows/publish.yml",
    "scripts/build-site.mjs",
    "scripts/release/approval-brief.mjs",
    "scripts/release/launch.mjs",
    "scripts/release/main-ci.mjs",
    "scripts/site/publication-check.mjs",
    "scripts/widgets/demos.mjs",
    "scripts/widgets/dist.mjs",
    "scripts/widgets/release-check.mjs",
    "scripts/widgets/release.mjs",
  ],
  npm: [
    ".github/workflows/release.yml",
    "scripts/release/approval-brief.mjs",
    "scripts/release/launch.mjs",
    "scripts/release/main-ci.mjs",
    "scripts/release/notes.mjs",
    "scripts/release/release-plan.mjs",
  ],
}

/** Where a change reaches neither npm package: anything elsewhere, a new file at the root included, may. */
export const OUTSIDE_PACKAGES = /^(\.claude|\.github|apps|catalog|docs|scripts|widgets)\/|^[A-Z_]+\.md$/

/** What a refused launch asks for. */
const AGAIN = {
  site: "Raise the site's version again in a new publication pull request (docs/operations/site-deploy.md)",
  npm: "Prepare a new release pull request (docs/operations/releasing.md)",
}

const SEMVER = /^\d+\.\d+\.\d+$/
const short = (sha) => sha.slice(0, 7)
const listed = (files) => `${files.slice(0, 5).join(", ")}${files.length > 5 ? ` and ${files.length - 5} more` : ""}`

/** git in `dir`, throwing when it fails. */
export const gitIn = (dir) => (...args) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 })

const lines = (out, separator = "\n") => out.split(separator).filter(Boolean)

/** The package.json `file` at `rev`; null when `rev` has none. */
function manifestAt(git, rev, file) {
  if (!lines(git("ls-tree", "--name-only", "-z", rev, "--", file), "\0").length) return null
  return JSON.parse(git("show", `${rev}:${file}`))
}

/** Whether `file`, a package.json, says the same at both commits but for its version. */
function onlyItsVersion(git, sha, run, file) {
  const [before, after] = [sha, run].map((rev) => manifestAt(git, rev, file))
  return Boolean(before && after) && JSON.stringify({ ...before, version: "" }) === JSON.stringify({ ...after, version: "" })
}

/** `["file x.y.z"]`: the versions of the site and the widgets at `sha` that a later commit, up to `run`, lowered or removed. */
function loweredSince(git, sha, run) {
  const files = lines(git("ls-tree", "-r", "--name-only", "-z", sha, "--", SITE_MANIFEST, "widgets"), "\0")
  return files
    .filter((f) => f === SITE_MANIFEST || /^widgets\/[^/_][^/]*\/package\.json$/.test(f))
    .map((file) => ({ file, version: manifestAt(git, sha, file).version }))
    .filter(({ file, version }) =>
      lines(git("rev-list", "--first-parent", `${sha}..${run}`, "--", file)).some((c) => {
        const then = manifestAt(git, c, file)?.version ?? ""
        return !SEMVER.test(then) || isAbove(version, then)
      }),
    )
    .map(({ file, version }) => `${file} ${version}`)
}

/** Why a `what` release ("site" or "npm") may not launch at `sha` from the run at `run`: empty when it may. */
export function launchProblems(what, sha, run, git) {
  if (git("rev-parse", "--is-shallow-repository").trim() !== "false") return ["this clone is shallow: the check needs main's whole history"]
  if (!lines(git("rev-list", "--first-parent", run)).includes(sha)) return [`${sha} is not on main's first-parent line: launch at a pull request's merge into main`]

  const problems = []
  const changed = lines(git("diff-tree", "-r", "--name-only", "--no-renames", "-z", sha, run), "\0")
  const ran = changed.filter((f) => RUNS[what].includes(f))
  if (ran.length) problems.push(`main changed how it releases since ${short(sha)} (${listed(ran)}): its review didn't read this run. ${AGAIN[what]}`)
  if (what === "npm") {
    const packed = changed.filter((f) => !OUTSIDE_PACKAGES.test(f) || (/(^|\/)package\.json$/.test(f) && !onlyItsVersion(git, sha, run, f)))
    if (packed.length) problems.push(`main changed what npm's packages are made of since ${short(sha)} (${listed(packed)}), and their provenance names this run's commit. ${AGAIN.npm}`)
  } else {
    const lowered = loweredSince(git, sha, run)
    if (lowered.length) problems.push(`main lowered or removed a version since ${short(sha)} (${listed(lowered)}): what was taken back isn't published. ${AGAIN.site}`)
  }
  return problems
}

/** The version the `site` branch publishes, from its last commit's message (publish.yml); null when it names none. */
export function publishedSite(repo, api = ghApi) {
  const head = api(`repos/${repo}/git/matching-refs/heads/site`).find((r) => r.ref === "refs/heads/site")
  return head ? (/^Publish the site (\d+\.\d+\.\d+)$/m.exec(api(`repos/${repo}/git/commits/${head.object.sha}`).message)?.[1] ?? null) : null
}

function main() {
  const [what, sha, run] = process.argv.slice(2)
  const repo = process.env.GITHUB_REPOSITORY
  if (!RUNS[what] || ![sha, run].every((c) => /^[0-9a-f]{40}$/.test(c ?? "")) || !repo) {
    console.error("Usage: GITHUB_REPOSITORY=<owner/repo> node scripts/release/launch.mjs site|npm <40-hex sha> <the run's commit>")
    process.exit(2)
  }
  const git = gitIn(fileURLToPath(new URL("../..", import.meta.url)))
  let problems
  try {
    problems = launchProblems(what, sha, run, git)
    if (what === "site" && !problems.length) {
      const [published, version] = [publishedSite(repo), manifestAt(git, sha, SITE_MANIFEST).version]
      if (published && isAbove(published, version)) problems.push(`the site ${published} is published: ${version}, at ${short(sha)}, is older and would roll it back. ${AGAIN.site}`)
    }
  } catch (e) {
    problems = [`the launch can't be checked, so it is refused: ${String(e.stderr || e.message).trim().split("\n")[0]}`]
  }
  if (problems.length) {
    for (const p of problems) console.log(`::error::${p.replace(/[\r\n]/g, " ")}`)
    process.exit(1)
  }
  const since = lines(git("rev-list", "--first-parent", `${sha}..${run}`)).length
  const message = since ? `Launched at ${sha}; main's tip, ${since} merge(s) later, is ${run}.` : `Launched at ${sha}, main's tip.`
  console.log(message)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${message}\n`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
