// create-grist-widget update [--dry-run] [--json] [--files-only] [--no-pr] [--min-age-days <n>]
//
// One command, one pull request, for an SDK update in a widget repository
// (ADR 0026, decision 3). On a branch at origin/dev, clean:
//   1. picks the newest release of create-grist-widget (with the
//      grist-widget-sdk of the same number) that is at least --min-age-days
//      old (default 7: the cooldown the template's Dependabot had, longer than
//      pnpm's 24 hours, since these two packages are the first a compromise
//      of their publishing would reach), and newer than the widget's;
//   2. moves both in package.json, and installs. It never writes a
//      minimumReleaseAgeExclude entry: if pnpm-workspace.yaml's age
//      exceptions change, it stops and puts package.json back;
//   3. runs that release's `create-grist-widget upgrade`, and installs again;
//   4. commits on a branch update/create-grist-widget-<version>, pushes it, and
//      opens one pull request into dev (with gh), its description listing
//      what upgrade couldn't rewrite.
//
// --dry-run says which version it would take, and changes nothing.
// --files-only does steps 2 and 3 and stops: the template's daily notice
// (.github/workflows/sdk-update.yml) uses it in a read-only job to try the
// update before saying it is there.
// --no-pr commits on the branch and stops there.
//
// The new release's code runs on this machine (its install, its upgrade),
// as `upgrade` always did: what protects you is the wait, not where it runs.

import { execFileSync } from "node:child_process"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"

const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/
export const PACKAGES = ["create-grist-widget", "grist-widget-sdk"]
export const DEFAULT_MIN_AGE_DAYS = 7

export function updateArgs(argv) {
  const out = { dryRun: false, json: false, filesOnly: false, pr: true, minAgeDays: DEFAULT_MIN_AGE_DAYS, registry: "https://registry.npmjs.org" }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === "--dry-run") out.dryRun = true
    else if (a === "--json") out.json = true
    else if (a === "--files-only") out.filesOnly = true
    else if (a === "--no-pr") out.pr = false
    else if (a === "--min-age-days") out.minAgeDays = Number(argv[++i])
    else if (a === "--registry") out.registry = argv[++i]
    else throw new Error(`update: unknown argument ${JSON.stringify(a)}`)
  }
  if (!Number.isFinite(out.minAgeDays) || out.minAgeDays < 1) throw new Error("update: --min-age-days takes a number of days, 1 or more (pnpm's own wait is a day)")
  if (!/^https:\/\/[^\s/]+(\/[^\s]*)?$/.test(out.registry ?? "")) throw new Error("update: --registry takes an https URL")
  return out
}

const cmp = (a, b) => {
  const pa = SEMVER.exec(a).slice(1).map(Number)
  const pb = SEMVER.exec(b).slice(1).map(Number)
  return pa[0] - pb[0] || pa[1] - pb[1] || pa[2] - pb[2]
}

/** The lowest version a `^x.y.z`, `~x.y.z` or `x.y.z` range allows, or null. */
export function rangeVersion(range) {
  const m = /^[\^~]?(\d+\.\d+\.\d+)$/.exec(String(range ?? "").trim())
  return m ? m[1] : null
}

/**
 * The version to move to: the newest plain x.y.z of create-grist-widget,
 * published at least `minAgeDays` before `now`, with grist-widget-sdk at the
 * same number just as old, and above `current`. Null when there is none.
 * `packuments` are the registry's documents, by package name.
 */
export function chooseVersion({ packuments, current, minAgeDays, now = new Date() }) {
  const cutoff = now.getTime() - minAgeDays * 86_400_000
  const oldEnough = (name, v) => {
    const t = packuments[name]?.time?.[v]
    return Boolean(t) && Date.parse(t) <= cutoff && Boolean(packuments[name]?.versions?.[v])
  }
  const candidates = Object.keys(packuments["create-grist-widget"]?.versions ?? {})
    .filter((v) => SEMVER.test(v) && PACKAGES.every((name) => oldEnough(name, v)))
    .filter((v) => !current || cmp(v, current) > 0)
    .sort(cmp)
  return candidates.at(-1) ?? null
}

/** package.json's text with both packages at `^version`, where they are; throws if one is missing. */
export function withVersions(pkgText, version) {
  const pkg = JSON.parse(pkgText)
  for (const name of PACKAGES) {
    const section = ["dependencies", "devDependencies"].find((s) => pkg[s]?.[name])
    if (!section) throw new Error(`update: package.json has no ${name}`)
    pkg[section][name] = `^${version}`
  }
  const indent = /^(\s+)"/m.exec(pkgText)?.[1] ?? "  "
  return `${JSON.stringify(pkg, null, indent)}\n`
}

/** The minimumReleaseAgeExclude block of a pnpm-workspace.yaml, as text ("" when none). */
export function ageExceptions(workspaceText) {
  const lines = String(workspaceText ?? "").split("\n")
  const start = lines.findIndex((l) => /^minimumReleaseAgeExclude\s*:/.test(l))
  if (start < 0) return ""
  let end = start + 1
  while (end < lines.length && (/^\s+/.test(lines[end]) || lines[end] === "")) end++
  return lines.slice(start, end).join("\n").trim()
}

/** The lines of upgrade's output that ask for a change by hand. */
export function handWork(upgradeOutput) {
  const lines = String(upgradeOutput ?? "").split("\n")
  const start = lines.findIndex((l) => l.startsWith("SDK names left for you to change"))
  if (start < 0) return []
  const out = []
  for (const l of lines.slice(start + 1)) {
    if (!l.startsWith("  ")) break
    out.push(l.trim())
  }
  return out
}

async function packument(registry, name) {
  const r = await fetch(`${registry.replace(/\/$/, "")}/${name}`, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(30_000) })
  if (!r.ok) throw new Error(`update: the registry answered ${r.status} for ${name}`)
  return r.json()
}

/** The command: returns the exit code. */
export async function runUpdate(argv, { cwd = process.cwd(), now = new Date(), log = console.log, run = null, fetchPackument = packument } = {}) {
  let args
  try {
    args = updateArgs(argv)
  } catch (e) {
    console.error(String(e?.message ?? e))
    return 2
  }
  const exec = run ?? ((cmd, cmdArgs, opts = {}) => execFileSync(cmd, cmdArgs, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], ...opts }))
  const say = (result) => (args.json ? log(JSON.stringify(result)) : result.message && log(result.message))
  const pkgPath = path.join(cwd, "package.json")
  if (!existsSync(pkgPath)) {
    console.error("update: no package.json here: run it in the widget's folder")
    return 2
  }
  const pkgText = readFileSync(pkgPath, "utf8")
  const pkg = JSON.parse(pkgText)
  const current = rangeVersion(pkg.dependencies?.["create-grist-widget"] ?? pkg.devDependencies?.["create-grist-widget"])
  if (!current) {
    console.error("update: package.json's create-grist-widget isn't a plain ^x.y.z range")
    return 2
  }

  if (!args.dryRun && !args.filesOnly) {
    if (exec("git", ["status", "--porcelain"]).trim()) {
      console.error("update: commit or set aside your changes first: the update is one commit of its own")
      return 2
    }
    exec("git", ["fetch", "--quiet", "origin", "dev"])
    if (exec("git", ["rev-parse", "HEAD"]).trim() !== exec("git", ["rev-parse", "FETCH_HEAD"]).trim()) {
      console.error("update: run it at origin/dev (git switch dev && git pull): the pull request goes into dev")
      return 2
    }
  }

  let packuments
  try {
    packuments = Object.fromEntries(await Promise.all(PACKAGES.map(async (name) => [name, await fetchPackument(args.registry, name)])))
  } catch (e) {
    console.error(String(e?.message ?? e))
    return 1
  }
  const version = chooseVersion({ packuments, current, minAgeDays: args.minAgeDays, now })
  if (!version) {
    // The newest release of all, to say when one exists but isn't old enough yet.
    const newest = chooseVersion({ packuments, current, minAgeDays: 0, now })
    const message = newest
      ? `create-grist-widget ${newest} is out but less than ${args.minAgeDays} days old: the widget stays on ${current} for now.`
      : `The widget is on create-grist-widget ${current}, the newest release: nothing to update.`
    say({ status: "current", from: current, ...(newest ? { waiting: newest } : {}), message })
    return 0
  }
  if (args.dryRun) {
    say({ status: "available", from: current, to: version, message: `create-grist-widget and grist-widget-sdk ${version} are available (from ${current}).` })
    return 0
  }

  // 2. The versions, then the install, with the age exceptions held still.
  const workspacePath = path.join(cwd, "pnpm-workspace.yaml")
  const exceptionsBefore = ageExceptions(existsSync(workspacePath) ? readFileSync(workspacePath, "utf8") : "")
  writeFileSync(pkgPath, withVersions(pkgText, version))
  exec("pnpm", ["install"], { stdio: ["ignore", "inherit", "inherit"] })
  if (ageExceptions(existsSync(workspacePath) ? readFileSync(workspacePath, "utf8") : "") !== exceptionsBefore) {
    writeFileSync(pkgPath, pkgText)
    console.error("update: the install changed pnpm-workspace.yaml's minimumReleaseAgeExclude: it never does that. package.json is put back; look at pnpm-workspace.yaml.")
    return 1
  }

  // 3. That release's upgrade, then the install again.
  const upgradeOutput = exec("pnpm", ["exec", "create-grist-widget", "upgrade"])
  exec("pnpm", ["install"], { stdio: ["ignore", "inherit", "inherit"] })
  const byHand = handWork(upgradeOutput)
  if (args.filesOnly) {
    say({ status: "applied", from: current, to: version, byHand, upgrade: upgradeOutput, message: upgradeOutput })
    return 0
  }

  // 4. One commit on a branch of its own, and one pull request into dev.
  const branch = `update/create-grist-widget-${version}`
  exec("git", ["switch", "--quiet", "-c", branch])
  exec("git", ["add", "--all"])
  exec("git", ["commit", "--quiet", "-m", `create-grist-widget and grist-widget-sdk ${version}`, "-m", `From ${current}: the versions, then create-grist-widget upgrade.`])
  const body = [
    `grist-widget-sdk and create-grist-widget ${version} (from ${current}), with the template's files upgraded by \`create-grist-widget upgrade\`.`,
    "",
    byHand.length ? "**Left to change by hand** (https://gristwidgets.com/docs/cli/upgrading#renamed-sdk-names):" : "Nothing left to change by hand.",
    ...byHand.map((l) => `- \`${l.replace(/`/g, "'")}\``),
    "",
    "Release notes: https://github.com/ArthurBlanchon/grist-widget-sdk/blob/main/packages/create-grist-widget/CHANGELOG.md",
  ].join("\n")
  if (!args.pr) {
    say({ status: "committed", from: current, to: version, branch, byHand, message: `Committed on ${branch}. To open the pull request: git push -u origin ${branch}, then open it into dev.` })
    return 0
  }
  exec("git", ["push", "--quiet", "-u", "origin", branch], { stdio: ["ignore", "inherit", "inherit"] })
  let url = null
  try {
    url = exec("gh", ["pr", "create", "--base", "dev", "--head", branch, "--title", `create-grist-widget and grist-widget-sdk ${version}`, "--body", body]).trim()
  } catch {
    // No gh, or not signed in: the branch is pushed, the pull request is the person's.
  }
  say({ status: "opened", from: current, to: version, branch, byHand, url, message: url ? `Opened ${url}` : `Pushed ${branch}: open its pull request into dev.` })
  return 0
}
