// create-grist-widget release-check [--site <gh-pages checkout, default ../site>] [--repo <name>]
//   [--owner-repo <owner/repo>] [--head <sha>] [--base-ref <ref, default origin/main>]
// (--repo and --owner-repo default to $GITHUB_REPOSITORY, else to git's origin.)
//
// On a pull request into main, in a widget repository (ADR 0026, decision 2):
// merging into main is releasing, so a built change is released, or this
// fails and says why. Merging a change that reaches the build without a new
// version would publish nothing, with every other check green.
//
//   - Nothing published yet (no v<version>/ in the gh-pages checkout that
//     this repository's deploy published, by the deploy's own rule): the
//     merge publishes the first release. Passes.
//   - A new version (no v<version>/ for package.json's version): the merge
//     publishes it, and moves latest/ to it. It must be higher than the
//     newest published, or latest/ would go back. The commit that set the
//     version must be the pull request's last, apart from merges, so
//     nothing lands under it without its changelog line. Passes, or fails
//     saying which.
//   - A version already published: the widget is built as the release builds
//     it (vite build --base /<repo>/v<version>/, then its manifest) and
//     compared with v<version>/, leaving out what a deploy adds or changes on
//     every build (showcase-meta.json, version.json, the manifest's
//     lastUpdatedAt and the SDK's and CLI's versions it records). The same
//     build passes: a docs change, say. Another fails: raise the version
//     (pnpm release), or keep the change on dev until the next release.
//
// It runs the widget's own build (Vite and its plugins), so it belongs in a
// job with a read-only token, as the template's ci.yml runs it. The gh-pages
// checkout must sit outside the widget's folder: Tailwind reads every file
// there that git doesn't ignore, and the build would take class names from
// what is published.

import { execFileSync } from "node:child_process"
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

import { basePathFor, isGenuineRelease, userSiteProblem } from "./deploy.mjs"
import { MANIFEST_FILE, writeManifest } from "./manifest.mjs"

const SEMVER = /^\d+\.\d+\.\d+$/

/** Files a deploy adds next to the build, or rewrites on every build. */
export const DEPLOY_ONLY = new Set(["showcase-meta.json", "version.json"])

/** `owner/repo` from a GitHub remote URL (https or ssh), or null. */
export function ownerRepoFromRemote(url) {
  const m = /github\.com[:/]([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?\/?$/.exec(String(url ?? "").trim())
  return m ? `${m[1]}/${m[2]}` : null
}

export function releaseCheckArgs(argv, env = process.env, remote = null) {
  const ownerRepo = env.GITHUB_REPOSITORY ?? ownerRepoFromRemote(remote)
  const out = { site: "../site", repo: ownerRepo?.split("/")[1] ?? null, ownerRepo, head: "HEAD", baseRef: "origin/main" }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const value = () => {
      const v = argv[++i]
      if (v === undefined || v === "") throw new Error(`release-check: ${a} needs a value`)
      return v
    }
    if (a === "--site") out.site = value()
    else if (a === "--repo") out.repo = value()
    else if (a === "--owner-repo") out.ownerRepo = value()
    else if (a === "--head") out.head = value()
    else if (a === "--base-ref") out.baseRef = value()
    else throw new Error(`release-check: unknown argument ${JSON.stringify(a)}`)
  }
  if (!out.repo || !/^[A-Za-z0-9._-]+$/.test(out.repo)) throw new Error("release-check: --repo <name> (defaults to $GITHUB_REPOSITORY's, else git's origin)")
  // The manifest names the repository: a guess would differ from what is published.
  if (!out.ownerRepo || !/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(out.ownerRepo)) throw new Error("release-check: --owner-repo <owner/repo> (defaults to $GITHUB_REPOSITORY, else git's origin)")
  const refused = userSiteProblem(out.ownerRepo)
  if (refused) throw new Error(`release-check: ${refused}`)
  for (const [name, ref] of [["--head", out.head], ["--base-ref", out.baseRef]]) {
    if (!/^[A-Za-z0-9._/~^-]+$/.test(ref) || ref.startsWith("-")) throw new Error(`release-check: ${name} takes a commit`)
  }
  return out
}

const bySemver = (a, b) => {
  const [pa, pb] = [a, b].map((v) => v.split(".").map(Number))
  return pa[0] - pb[0] || pa[1] - pb[1] || pa[2] - pb[2]
}

/**
 * The versions this repository published in a gh-pages checkout, oldest
 * first: its v<x.y.z>/ folders that the deploy counts as its own releases
 * (isGenuineRelease: a showcase-meta.json naming `repo`).
 */
export function publishedVersions(site, repo) {
  if (!site || !existsSync(site)) return []
  return readdirSync(site, { withFileTypes: true })
    .filter((e) => e.isDirectory() && e.name.startsWith("v") && SEMVER.test(e.name.slice(1)) && existsSync(path.join(site, e.name, "index.html")) && isGenuineRelease(path.join(site, e.name), repo))
    .map((e) => e.name.slice(1))
    .sort(bySemver)
}

/** A manifest's text without what changes on every build or with the tools alone: what Grist shows of the widget. */
export function comparableManifest(text) {
  try {
    const m = JSON.parse(text)
    delete m.lastUpdatedAt
    if (m.gristWidgetSdk) {
      delete m.gristWidgetSdk.sdk
      delete m.gristWidgetSdk.createGristWidget
    }
    return JSON.stringify(m)
  } catch {
    return text
  }
}

function files(dir, base = dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) files(p, base, out)
    else out.push(path.relative(base, p).split(path.sep).join("/"))
  }
  return out
}

/** The paths that differ between a build and a published version, apart from DEPLOY_ONLY. */
export function publishedDifferences(buildDir, publishedDir) {
  const keep = (f) => !DEPLOY_ONLY.has(f)
  const built = new Set(files(buildDir).filter(keep))
  const published = new Set(files(publishedDir).filter(keep))
  const out = []
  for (const f of [...new Set([...built, ...published])].sort()) {
    if (!built.has(f) || !published.has(f)) {
      out.push(f)
      continue
    }
    const a = readFileSync(path.join(buildDir, f))
    const b = readFileSync(path.join(publishedDir, f))
    const same = f === MANIFEST_FILE ? comparableManifest(a.toString("utf8")) === comparableManifest(b.toString("utf8")) : statSync(path.join(buildDir, f)).size === statSync(path.join(publishedDir, f)).size && a.equals(b)
    if (!same) out.push(f)
  }
  return out
}

/**
 * The commits after the one that set package.json's version, up to `head`,
 * merges left out, and those `baseRef` (main) already has: what a release at
 * `head` would publish without its changelog line. `git` runs git and
 * returns its output.
 */
/** Whether commit `sha` changes CHANGELOG.md and nothing else: a tweak to the entry, which publishes nothing. */
function onlyChangelog(git, sha) {
  try {
    return git(["diff-tree", "--no-commit-id", "--name-only", "-r", sha]).trim() === "CHANGELOG.md"
  } catch {
    return false
  }
}

export function commitsAfterVersion(git, head, baseRef = null) {
  const versionCommit = git(["log", "-1", "--format=%H", "-G", '"version"', head, "--", "package.json"]).trim()
  if (!versionCommit) return { versionCommit: null, after: [] }
  const range = [`${versionCommit}..${head}`, ...(baseRef ? [`^${baseRef}`] : [])]
  const after = git(["log", "--no-merges", "--format=%h %s", ...range])
    .split("\n")
    .filter(Boolean)
    .filter((l) => !onlyChangelog(git, l.split(" ")[0]))
  return { versionCommit, after }
}

/** The `<!-- release-base: <sha> -->` that `create-grist-widget release` writes under `version`'s CHANGELOG.md heading, or null. */
export function releaseBase(changelog, version) {
  const lines = String(changelog ?? "").split("\n")
  const at = lines.findIndex((l) => l.startsWith(`## ${version} `) || l.trim() === `## ${version}`)
  if (at < 0) return null
  for (const l of lines.slice(at + 1)) {
    if (l.startsWith("## ")) break
    const m = /^<!-- release-base: ([0-9a-f]{7,40}) -->$/.exec(l.trim())
    if (m) return m[1]
  }
  return null
}

/**
 * The commits that reached `head` after `version`'s release branch was cut,
 * other than the version's own commit: what its changelog doesn't list. A
 * squash or rebase merge of the release pull request puts its commit after
 * them, so commitsAfterVersion doesn't see them; the base its entry records
 * does. `{ base, unlisted }`, with base null for an entry that records none.
 */
export function commitsSinceReleaseBase(git, head, version, versionCommit, baseRef = null) {
  let changelog
  try {
    changelog = git(["show", `${head}:CHANGELOG.md`])
  } catch {
    return { base: null, unlisted: [] }
  }
  const base = releaseBase(changelog, version)
  if (!base) return { base: null, unlisted: [] }
  try {
    git(["cat-file", "-e", `${base}^{commit}`])
  } catch {
    return { base, unlisted: null }
  }
  const range = [`${base}..${head}`, ...(baseRef ? [`^${baseRef}`] : [])]
  const unlisted = git(["log", "--no-merges", "--format=%H %h %s", ...range])
    .split("\n")
    .filter(Boolean)
    .filter((l) => !versionCommit || !l.startsWith(`${versionCommit} `))
    .filter((l) => !onlyChangelog(git, l.split(" ")[0]))
    .map((l) => l.slice(l.indexOf(" ") + 1))
  return { base, unlisted }
}

/**
 * The check: `{ ok, lines }`. `build(base, outDir)` builds the widget as the
 * release does; `git` runs git in the widget.
 */
export async function releaseCheck({ widgetDir, site, repo, head, baseRef = null, git, build }) {
  const { version } = JSON.parse(readFileSync(path.join(widgetDir, "package.json"), "utf8"))
  if (!SEMVER.test(version ?? "")) return { ok: false, lines: [`package.json: version must be x.y.z, not ${JSON.stringify(version)}`] }
  const rel = path.relative(widgetDir, site)
  if (rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel))) {
    return { ok: false, lines: [`${site}: the gh-pages checkout is inside the widget's folder, where the build reads it (Tailwind's class names): put it outside`] }
  }
  const published = publishedVersions(site, repo)
  if (!published.length) return { ok: true, lines: ["Nothing is published yet: merging publishes the first release."] }

  if (!published.includes(version)) {
    const newest = published.at(-1)
    if (bySemver(version, newest) < 0) {
      return {
        ok: false,
        lines: [`package.json says ${version}, lower than v${newest}, the newest published: merging would move latest/ back to it. Raise the version above ${newest}.`],
      }
    }
    const { versionCommit, after } = commitsAfterVersion(git, head, baseRef)
    if (after.length) {
      return {
        ok: false,
        lines: [
          `Merging publishes v${version}, but ${after.length === 1 ? "a commit comes" : `${after.length} commits come`} after the one that set it (${versionCommit?.slice(0, 7)}): ${after.length === 1 ? "it" : "they"} would be released under v${version} without a changelog line.`,
          ...after.slice(0, 10).map((c) => `  ${c}`),
          "Run pnpm release again at origin/dev, so a version's commit comes last (the version moves on by one; the one before is never published).",
        ],
      }
    }
    const { base, unlisted } = commitsSinceReleaseBase(git, head, version, versionCommit, baseRef)
    if (unlisted === null) {
      return {
        ok: false,
        lines: [`v${version}'s changelog entry was written from ${base.slice(0, 7)}, which isn't in this history: run pnpm release again at origin/dev.`],
      }
    }
    if (unlisted.length) {
      return {
        ok: false,
        lines: [
          `Merging publishes v${version}, but ${unlisted.length === 1 ? "a commit" : `${unlisted.length} commits`} reached dev after its release branch was cut (${base.slice(0, 7)}), and ${unlisted.length === 1 ? "isn't" : "aren't"} in its changelog:`,
          ...unlisted.slice(0, 10).map((c) => `  ${c}`),
          "Run pnpm release again at origin/dev, so the changelog lists everything the version publishes (the version moves on by one; the one before is never published).",
        ],
      }
    }
    return { ok: true, lines: [`Merging publishes v${version}.`] }
  }

  const outDir = mkdtempSync(path.join(tmpdir(), "release-check-"))
  try {
    await build(basePathFor(repo, "release", version), outDir)
    const differences = publishedDifferences(outDir, path.join(site, `v${version}`))
    if (!differences.length) return { ok: true, lines: [`The build is v${version}'s, already published: merging releases nothing, and nothing needs it.`] }
    return {
      ok: false,
      lines: [
        `The build differs from v${version}, already published, and package.json still says ${version}: merging would publish nothing.`,
        ...differences.slice(0, 10).map((f) => `  ${f}`),
        ...(differences.length > 10 ? [`  and ${differences.length - 10} more`] : []),
        "Raise the version on dev (pnpm release patch, minor or major), or keep this change on dev until the next release.",
        "A Dependabot pull request opened on main: close it, and take its update through dev.",
      ],
    }
  } finally {
    rmSync(outDir, { recursive: true, force: true })
  }
}

/** The command: returns the exit code. */
export async function runReleaseCheck(argv, { cliVersion = null, cwd = process.cwd(), env = process.env } = {}) {
  let args
  let remote = null
  try {
    remote = execFileSync("git", ["remote", "get-url", "origin"], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
  } catch {
    // No origin: --repo and --owner-repo, or $GITHUB_REPOSITORY, say which.
  }
  try {
    args = releaseCheckArgs(argv, env, remote)
  } catch (e) {
    console.error(String(e?.message ?? e))
    return 2
  }
  const git = (gitArgs) => execFileSync("git", gitArgs, { cwd, encoding: "utf8" })
  const build = async (base, outDir) => {
    execFileSync("pnpm", ["exec", "vite", "build", "--base", base, "--outDir", outDir, "--emptyOutDir"], { cwd, stdio: ["ignore", "inherit", "inherit"] })
    await writeManifest({ widgetDir: cwd, distDir: outDir, base, ownerRepo: args.ownerRepo, cliVersion })
  }
  // The base, when this checkout has it: commits it already holds aren't the pull request's.
  let baseRef = null
  try {
    git(["rev-parse", "--verify", "--quiet", `${args.baseRef}^{commit}`])
    baseRef = args.baseRef
  } catch {
    // Not fetched: every commit after the version's counts.
  }
  const { ok, lines } = await releaseCheck({ widgetDir: cwd, site: path.resolve(cwd, args.site), repo: args.repo, head: args.head, baseRef, git, build })
  for (const line of lines) (ok ? console.log : console.error)(line)
  if (env.GITHUB_STEP_SUMMARY) {
    const { appendFileSync } = await import("node:fs")
    // Commit subjects and file names come from the pull request: shown as text, never as markdown.
    const fence = "`".repeat(3)
    const text = lines.join("\n").replaceAll(fence, "'".repeat(3))
    appendFileSync(env.GITHUB_STEP_SUMMARY, `### Release check: ${ok ? "passes" : "fails"}\n\n${fence}text\n${text}\n${fence}\n`)
  }
  return ok ? 0 : 1
}
