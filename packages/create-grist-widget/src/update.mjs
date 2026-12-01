// create-grist-widget update [--dry-run] [--json] [--no-pr] [--try] [--branch <name>] [--min-age-days <n>]
//
// One command, one pull request, for an SDK update in a widget repository
// (ADR 0026, decision 3). With nothing uncommitted, at origin/dev:
//   1. picks the newest release of create-grist-widget (with the
//      grist-widget-sdk of the same number) that is at least 7 days old
//      (longer than pnpm's 24 hours, since these two packages are the first
//      a compromise of their publishing would reach; --min-age-days can only
//      raise it), newer
//      than the widget's, deprecated in neither package, and no higher than
//      npm's `latest`;
//   2. on a new branch (update/create-grist-widget-<version>, or --branch),
//      installs exactly that version of both (pnpm add <name>@<version>,
//      which writes ^<version>), checks that is what got installed, and
//      commits;
//   3. runs that release's `create-grist-widget upgrade` on the clean tree,
//      installs again, and commits what it changed;
//   4. pushes the branch and opens one pull request into dev (with gh),
//      listing what upgrade left to change by hand.
// It never adds a minimumReleaseAgeExclude entry: when an install does, it
// stops. On any failure before the push, the branch is dropped and you are
// back where you started, dev untouched.
//
// --dry-run says which version it would take, and changes nothing.
// --no-pr commits on the branch and stops there.
// --try is for the template's daily notice (.github/workflows/sdk-update.yml):
// in a read-only CI checkout, no origin/dev check, commits on a local branch
// as github-actions[bot], no push.
//
// The new release's code runs on this machine (its install, its upgrade):
// what protects you is the wait, not where it runs.

import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"

import { addedAgeExceptions } from "./age-exceptions.mjs"
import { branchNameProblem, pushAndOpenPr } from "./branch-pr.mjs"

const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/
export const PACKAGES = ["create-grist-widget", "grist-widget-sdk"]
export const DEFAULT_MIN_AGE_DAYS = 7
const BOT = ["-c", "user.name=github-actions[bot]", "-c", "user.email=41898282+github-actions[bot]@users.noreply.github.com"]

export function updateArgs(argv) {
  const out = { dryRun: false, json: false, pr: true, try: false, branch: null, minAgeDays: DEFAULT_MIN_AGE_DAYS }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const value = () => {
      const v = argv[++i]
      if (v === undefined || v === "") throw new Error(`update: ${a} needs a value`)
      return v
    }
    if (a === "--dry-run") out.dryRun = true
    else if (a === "--json") out.json = true
    else if (a === "--no-pr") out.pr = false
    else if (a === "--try") out.try = true
    else if (a === "--branch") out.branch = value()
    else if (a === "--min-age-days") out.minAgeDays = Number(value())
    else throw new Error(`update: unknown argument ${JSON.stringify(a)}`)
  }
  if (!Number.isFinite(out.minAgeDays) || out.minAgeDays < DEFAULT_MIN_AGE_DAYS) {
    throw new Error(`update: --min-age-days only raises the wait: ${DEFAULT_MIN_AGE_DAYS} days or more. The wait is what protects the widget from a compromised release (ADR 0026); a newer one is taken once it is old enough.`)
  }
  const branchProblem = out.branch === null ? null : branchNameProblem(out.branch)
  if (branchProblem) throw new Error(`update: ${branchProblem}`)
  return out
}

export const cmp = (a, b) => {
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
 * The versions to consider, newest first: plain x.y.z of create-grist-widget,
 * published at least `minAgeDays` before `now`, with grist-widget-sdk at the
 * same number just as old, above `current`, and no higher than either
 * package's `latest` dist-tag (moving `latest` back is how a release is
 * pulled). `registry` holds each package's `time`, `versions` and `distTags`.
 */
export function candidates({ registry, current, minAgeDays, now = new Date() }) {
  const cutoff = now.getTime() - minAgeDays * 86_400_000
  const ok = (name, v) => {
    const doc = registry[name]
    const t = doc?.time?.[v]
    const latest = doc?.distTags?.latest
    return Boolean(t) && Date.parse(t) <= cutoff && (doc?.versions ?? []).includes(v) && Boolean(latest) && SEMVER.test(latest) && cmp(v, latest) <= 0
  }
  return (registry["create-grist-widget"]?.versions ?? [])
    .filter((v) => SEMVER.test(v) && PACKAGES.every((name) => ok(name, v)))
    .filter((v) => !current || cmp(v, current) > 0)
    .sort(cmp)
    .reverse()
}

/** One line of a report's text: control characters (a newline in a file name, say) become spaces. */
// eslint-disable-next-line no-control-regex -- control characters are what it removes
const oneLine = (x) => String(x ?? "").replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, " ")

/**
 * What `upgrade --json` printed: `{ text, byHand }`, the JSON line searched
 * from the end (pnpm may print after it). A release whose upgrade predates
 * --json prints its report as text instead (and ignores the flag): then the
 * hand changes are read from that text. Anything else is an error, not
 * "nothing left to change".
 */
export function upgradeResult(output) {
  const raw = String(output ?? "")
  const lines = raw.trim().split("\n")
  for (const line of [...lines].reverse()) {
    let r
    try {
      r = JSON.parse(line)
    } catch {
      continue
    }
    if (!r || typeof r !== "object" || !Array.isArray(r.sdkNamesLeft) || typeof r.text !== "string") continue
    const byHand = [
      ...r.sdkNamesLeft.map(({ file, line: at, name, hint }) => `${oneLine(file)}:${Number(at) || 0}  ${oneLine(name)}: ${oneLine(hint)}`),
      ...(Array.isArray(r.tsconfigsUnreadable) ? r.tsconfigsUnreadable : []).map((file) => `${oneLine(file)}: couldn't be read, so it wasn't switched to grist-widget-sdk's compiler settings: do it by hand`),
    ]
    return { text: r.text, byHand }
  }
  if (lines.some((l) => /^(Upgraded to|Already on) create-grist-widget /.test(l))) return { text: raw, byHand: handWork(raw) }
  throw new UpdateError(`update: couldn't read upgrade's report:\n${raw.trim().split("\n").slice(-5).join("\n")}`)
}

/** The lines of upgrade's printout that ask for a change by hand. */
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

/** The registry's view of a package, through npm (its registry, proxy and .npmrc): `{ time, versions, distTags }`. */
export function npmView(exec, name) {
  const doc = JSON.parse(exec("npm", ["view", name, "time", "versions", "dist-tags", "--json"]))
  return { time: doc.time ?? {}, versions: [].concat(doc.versions ?? []), distTags: doc["dist-tags"] ?? {} }
}

/** Whether `name@version` is deprecated, through npm. */
export function npmDeprecated(exec, name, version) {
  const out = exec("npm", ["view", `${name}@${version}`, "deprecated", "--json"]).trim()
  return out !== "" && out !== "null" && out !== '""'
}

class UpdateError extends Error {}

/** The command: returns the exit code. */
export async function runUpdate(argv, { cwd = process.cwd(), now = new Date(), log = console.log, run = null } = {}) {
  let args
  try {
    args = updateArgs(argv)
  } catch (e) {
    console.error(String(e?.message ?? e))
    return 2
  }
  // With --json, stdout carries the one result line: what pnpm and git print goes to stderr.
  const loud = { stdio: ["ignore", args.json ? 2 : "inherit", "inherit"] }
  const exec = run ?? ((cmd, cmdArgs, opts = {}) => execFileSync(cmd, cmdArgs, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], ...opts }) ?? "")
  const say = (result) => (args.json ? log(JSON.stringify(result)) : result.message && log(result.message))
  const fail = (message, code = 1) => {
    if (args.json) log(JSON.stringify({ status: "failed", message }))
    console.error(message)
    return code
  }

  const pkgPath = path.join(cwd, "package.json")
  if (!existsSync(pkgPath)) return fail("update: no package.json here: run it in the widget's folder", 2)
  const pkg = JSON.parse(readFileSync(pkgPath, "utf8"))
  const sectionOf = (name) => ["dependencies", "devDependencies"].find((s) => pkg[s]?.[name])
  for (const name of PACKAGES) if (!sectionOf(name)) return fail(`update: package.json has no ${name}`, 2)
  const ranges = PACKAGES.map((name) => rangeVersion(pkg[sectionOf(name)][name]))
  if (ranges.some((r) => !r)) return fail("update: package.json's create-grist-widget and grist-widget-sdk must be plain ^x.y.z ranges", 2)
  if (ranges[0] !== ranges[1]) {
    return fail(`update: package.json has create-grist-widget ${ranges[0]} and grist-widget-sdk ${ranges[1]}: they share a version number, so set both to the same one first`, 2)
  }
  const current = ranges[0]

  if (!args.dryRun) {
    const gitStep = (what, cmdArgs) => {
      try {
        return exec("git", cmdArgs)
      } catch (e) {
        throw new UpdateError(`update: ${what}: ${String(e?.stderr || e?.message || e).trim().split("\n")[0]}`)
      }
    }
    try {
      let status = gitStep("not a git repository, or git failed", ["status", "--porcelain"]).trim()
      // A widget scaffolded without its lockfile: the CI checkout's install wrote one. Kept as a commit of the try.
      if (args.try && status === "?? pnpm-lock.yaml") {
        gitStep("couldn't commit the lockfile", ["add", "pnpm-lock.yaml"])
        gitStep("couldn't commit the lockfile", [...BOT, "commit", "--quiet", "-m", "pnpm-lock.yaml"])
        status = ""
      }
      if (status) return fail("update: commit or set aside your changes first: the update is commits of its own", 2)
      if (!args.try) {
        gitStep("couldn't fetch origin's dev", ["fetch", "--quiet", "origin", "dev"])
        if (gitStep("git rev-parse failed", ["rev-parse", "HEAD"]).trim() !== gitStep("git rev-parse failed", ["rev-parse", "FETCH_HEAD"]).trim()) {
          return fail("update: run it at origin/dev (git switch dev && git pull): the pull request goes into dev", 2)
        }
      }
    } catch (e) {
      return fail(String(e?.message ?? e), 2)
    }
  }

  // 1. Which version.
  let version = null
  let newest
  try {
    const registry = Object.fromEntries(PACKAGES.map((name) => [name, npmView(exec, name)]))
    for (const v of candidates({ registry, current, minAgeDays: args.minAgeDays, now })) {
      if (PACKAGES.some((name) => npmDeprecated(exec, name, v))) continue
      version = v
      break
    }
    newest = candidates({ registry, current, minAgeDays: 0, now })[0] ?? null
  } catch (e) {
    return fail(`update: couldn't read the registry: ${String(e?.message ?? e).split("\n")[0]}`)
  }
  if (!version) {
    const message = newest
      ? `create-grist-widget ${newest} is out but less than ${args.minAgeDays} days old, or deprecated: the widget stays on ${current} for now.`
      : `The widget is on create-grist-widget ${current}, the newest release: nothing to update.`
    say({ status: "current", from: current, ...(newest ? { waiting: newest } : {}), message })
    return 0
  }
  if (args.dryRun) {
    say({ status: "available", from: current, to: version, message: `create-grist-widget and grist-widget-sdk ${version} are available (from ${current}).` })
    return 0
  }

  const branch = args.branch ?? `update/create-grist-widget-${version}`
  const startRef = exec("git", ["rev-parse", "--abbrev-ref", "HEAD"]).trim()
  const startSha = exec("git", ["rev-parse", "HEAD"]).trim()
  const commit = (subject, body) => exec("git", [...(args.try ? BOT : []), "commit", "--quiet", "-m", subject, "-m", body])
  const workspace = () => (existsSync(path.join(cwd, "pnpm-workspace.yaml")) ? readFileSync(path.join(cwd, "pnpm-workspace.yaml"), "utf8") : "")
  const noNewExceptions = (before, step) => {
    const added = addedAgeExceptions(before, workspace())
    if (added.length) throw new UpdateError(`update: ${step} added minimumReleaseAgeExclude entries (${added.join(", ")}): it never does that. Nothing is kept.`)
  }

  let upgradeOutput
  try {
    // --branch naming the branch it is on (an agent's own, at origin/dev): the commits go there.
    if (branch !== startRef) exec("git", ["switch", "--quiet", "-c", branch])
  } catch {
    return fail(`update: couldn't create the branch ${branch}: delete it, or pass --branch <another name>`, 2)
  }
  try {
    // 2. Exactly that version of both, installed, checked, committed.
    let before = workspace()
    for (const section of ["dependencies", "devDependencies"]) {
      const names = PACKAGES.filter((name) => sectionOf(name) === section)
      if (names.length) exec("pnpm", ["add", ...(section === "devDependencies" ? ["--save-dev"] : []), ...names.map((name) => `${name}@${version}`)], loud)
    }
    noNewExceptions(before, "the install")
    for (const name of PACKAGES) {
      const installed = JSON.parse(readFileSync(path.join(cwd, "node_modules", name, "package.json"), "utf8")).version
      if (installed !== version) throw new UpdateError(`update: ${name} ${installed} got installed, not ${version}`)
    }
    exec("git", ["add", "--all"])
    commit(`create-grist-widget and grist-widget-sdk ${version}`, `From ${current}.`)

    // 3. That release's upgrade, on a clean tree, then the install again.
    try {
      upgradeOutput = upgradeResult(exec("pnpm", ["exec", "create-grist-widget", "upgrade", "--json"]))
    } catch (e) {
      throw new UpdateError(`update: create-grist-widget ${version}'s upgrade refused or failed:\n${String(e?.stderr || e?.stdout || e?.message || e).trim()}`)
    }
    before = workspace()
    exec("pnpm", ["install", "--no-frozen-lockfile"], loud)
    noNewExceptions(before, "the install after upgrade")
    if (exec("git", ["status", "--porcelain"]).trim()) {
      exec("git", ["add", "--all"])
      commit(`create-grist-widget upgrade: the template's files of ${version}`, "create-grist-widget upgrade, then pnpm install.")
    }
  } catch (e) {
    // Back where it started: dev untouched, the branch gone.
    try {
      exec("git", ["reset", "--quiet", "--hard", startSha])
      exec("git", ["clean", "--quiet", "-fd"])
      if (branch !== startRef) {
        exec("git", ["switch", "--quiet", startRef === "HEAD" ? "--detach" : startRef, ...(startRef === "HEAD" ? [startSha] : [])])
        exec("git", ["branch", "--quiet", "-D", branch])
      }
    } catch {
      // Leave it to the person: the message below says where things are.
    }
    const why = e instanceof UpdateError ? e.message : `update: ${String(e?.stderr || e?.message || e).trim().split("\n")[0]}`
    const where = branch === startRef ? `${branch} is back at ${startSha.slice(0, 7)}` : `Back on ${startRef === "HEAD" ? startSha : startRef}, the branch ${branch} dropped`
    return fail(`${why}\n${where}: run pnpm install to put node_modules back too.`)
  }

  const byHand = upgradeOutput.byHand
  if (args.try) {
    say({ status: "tried", from: current, to: version, branch, byHand, message: upgradeOutput.text })
    return 0
  }
  if (!args.pr) {
    say({ status: "committed", from: current, to: version, branch, byHand, message: `Committed on ${branch}. Push it (git push -u origin ${branch}) and open its pull request into dev.` })
    return 0
  }

  // 4. Push, and one pull request into dev.
  const body = [
    `grist-widget-sdk and create-grist-widget ${version} (from ${current}), with the template's files upgraded by \`create-grist-widget upgrade\`.`,
    "",
    byHand.length ? "**Left to change by hand** (https://gristwidgets.com/docs/cli/upgrading#renamed-sdk-names):" : "Nothing left to change by hand.",
    ...byHand.map((l) => `- \`${l.replace(/`/g, "'")}\``),
    "",
    "Release notes: https://github.com/ArthurBlanchon/grist-widget-sdk/blob/main/packages/create-grist-widget/CHANGELOG.md",
  ].join("\n")
  const { pushed, url, error } = pushAndOpenPr(exec, { branch, title: `create-grist-widget and grist-widget-sdk ${version}`, body })
  if (!pushed) return fail(`update: the commits are on ${branch}, but ${error}`)
  say({ status: "opened", from: current, to: version, branch, byHand, url, message: url ? `Opened ${url}` : `Pushed ${branch}: open its pull request into dev.` })
  return 0
}
