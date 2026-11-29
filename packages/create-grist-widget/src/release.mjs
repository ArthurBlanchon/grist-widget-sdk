// `create-grist-widget release <patch|minor|major>` (`pnpm release` in a
// widget): the release commit, on a branch of its own with its pull request
// into dev, never a push to dev (ADR 0026, decision 4). Run at origin/dev, it
// bumps package.json's version (merging without a bump publishes nothing:
// the deploy skips a version already live), writes the CHANGELOG.md entry
// from what dev has that main doesn't, commits on release/v<version> (or
// --branch), pushes it and opens its pull request into dev. Once that is
// merged, the dev → main pull request is the release.

import { execFileSync } from "node:child_process"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"

import { branchNameProblem, githubRepoUrl, pushAndOpenPr } from "./branch-pr.mjs"

export const BUMPS = ["patch", "minor", "major"]

/** `1.2.3` bumped by `patch`, `minor` or `major`; a pre-release suffix is dropped. */
export function nextVersion(current, bump) {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/.exec(current ?? "")
  if (!m) throw new Error(`package.json's version "${current}" is not x.y.z`)
  const [major, minor, patch] = m.slice(1).map(Number)
  if (bump === "major") return `${major + 1}.0.0`
  if (bump === "minor") return `${major}.${minor + 1}.0`
  if (bump === "patch") return `${major}.${minor}.${patch + 1}`
  throw new Error(`release takes patch, minor or major, not "${bump}"`)
}

/** The commit subjects worth a changelog line: not merges, not earlier release commits. */
export function changelogLines(subjects) {
  return subjects
    .map((s) => s.trim())
    .filter((s) => s && !/^Merge (pull request|branch|remote-tracking branch) /.test(s) && !/^(chore: )?release[: ]/i.test(s))
}

/**
 * The CHANGELOG.md entry for `version`. `base`, the commit the release was
 * cut from, is kept in a comment: release-check reads it to find commits
 * that reached dev after it, which a squash merge would hide.
 */
export function changelogEntry({ version, date, lines, base = null }) {
  return `## ${version} — ${date}\n\n${base ? `<!-- release-base: ${base} -->\n\n` : ""}${lines.map((l) => `- ${l}`).join("\n")}\n`
}

/**
 * The changelog subjects of `git log --first-parent --format=%s%x1f%b%x1e`:
 * a merge commit GitHub made for a pull request ("Merge pull request #n
 * from …") stands for that pull request, under its title (the body's first
 * line), so a widget whose pull requests are merged with a merge commit gets
 * its changelog too.
 */
export function logSubjects(raw) {
  return String(raw ?? "")
    .split("\x1e")
    .map((r) => r.replace(/^\n/, ""))
    .filter((r) => r.trim())
    .map((r) => {
      const [subject, body = ""] = r.split("\x1f")
      const m = /^Merge pull request #(\d+) from \S+$/.exec(subject.trim())
      if (!m) return subject
      const title = body.split("\n").map((l) => l.trim()).find(Boolean)
      return title ? `${title} (#${m[1]})` : subject
    })
}

/** `changelog` (CHANGELOG.md's text, or "" when missing) with `entry` as its newest entry. */
export function withEntry(changelog, entry, title) {
  const text = changelog.trim() ? changelog : `# ${title}\n`
  const lines = text.split("\n")
  const heading = lines.findIndex((l) => /^# /.test(l))
  if (heading === -1) return `${entry}\n${text}`
  const before = lines.slice(0, heading + 1).join("\n")
  const after = lines.slice(heading + 1).join("\n").replace(/^\n+/, "")
  return `${before}\n\n${entry}${after ? `\n${after}` : ""}`
}

export { githubRepoUrl }

/** `{ bump, branch, pr }` from the command's arguments, or throws. */
export function releaseArgs(argv) {
  const out = { bump: null, branch: null, pr: true }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === "--no-pr") out.pr = false
    else if (a === "--branch") {
      out.branch = argv[++i] ?? ""
      const problem = branchNameProblem(out.branch)
      if (problem) throw new Error(problem)
    } else if (!a.startsWith("-") && out.bump === null) out.bump = a
    else throw new Error(`unknown argument ${JSON.stringify(a)}`)
  }
  if (!BUMPS.includes(out.bump)) throw new Error(`Usage: pnpm release <${BUMPS.join("|")}> [--branch <name>] [--no-pr]`)
  return out
}

/** Why `release` won't run here, or null: `{ branch, dirty, ahead, behind, hasMain, hasDev }`. */
export function releaseRefusal({ branch, dirty, ahead, behind, hasMain, hasDev = true }) {
  if (branch === "main") return "release runs at origin/dev (git switch dev && git pull), not on main: main only changes by merging dev into it."
  if (dirty) return "the working tree has uncommitted changes: commit or stash them first."
  if (!hasMain) return "origin/main doesn't exist yet: the widget's first release is the first merge of dev into main."
  if (!hasDev) return "origin/dev doesn't exist: push dev first (git push -u origin dev)."
  if (behind > 0 || ahead > 0) {
    return `run it at origin/dev (git switch dev && git pull): this is ${ahead} commit(s) ahead and ${behind} behind it, and the release's pull request goes into dev.`
  }
  return null
}

function git(cwd, args) {
  return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim()
}

/**
 * The release: `{ version, lines, branch, pushed, url, intoDevUrl, toMainUrl }`,
 * or throws with the reason it can't. `exec(cmd, args)` runs gh (and, in
 * tests, anything else); git runs for real.
 */
export function runRelease(cwd, bump, { today = new Date().toISOString().slice(0, 10), branch: branchName = null, pr = true, exec = null } = {}) {
  if (!BUMPS.includes(bump)) throw new Error(`Usage: pnpm release <${BUMPS.join("|")}>`)
  const run = exec ?? ((cmd, args) => execFileSync(cmd, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }) ?? "")
  git(cwd, ["fetch", "--quiet", "origin"])
  const startRef = git(cwd, ["rev-parse", "--abbrev-ref", "HEAD"])
  const startSha = git(cwd, ["rev-parse", "HEAD"])
  const dirty = git(cwd, ["status", "--porcelain"]) !== ""
  const hasRef = (ref) => {
    try {
      git(cwd, ["rev-parse", "--verify", "--quiet", ref])
      return true
    } catch {
      return false
    }
  }
  const hasMain = hasRef("origin/main")
  const hasDev = hasRef("origin/dev")
  const [behind, ahead] = hasDev ? git(cwd, ["rev-list", "--left-right", "--count", "origin/dev...HEAD"]).split(/\s+/).map(Number) : [0, 0]
  const refusal = releaseRefusal({ branch: startRef, dirty, ahead, behind, hasMain, hasDev })
  if (refusal) throw new Error(refusal)

  const subjects = logSubjects(git(cwd, ["log", "--first-parent", "--format=%s%x1f%b%x1e", "origin/main..HEAD"]))
  const lines = changelogLines(subjects)
  if (lines.length === 0) throw new Error("dev has nothing main doesn't: there is nothing to release.")

  const pkgPath = path.join(cwd, "package.json")
  const pkg = JSON.parse(readFileSync(pkgPath, "utf8"))
  const version = nextVersion(pkg.version, bump)
  const branch = branchName ?? `release/v${version}`
  // --branch naming the branch it is on (an agent's own, at origin/dev): the commit goes there.
  const inPlace = branch === startRef
  if (!inPlace) {
    try {
      git(cwd, ["switch", "--quiet", "-c", branch])
    } catch {
      throw new Error(`couldn't create the branch ${branch}: it exists already. Delete it, run from it (--branch ${branch} while on it, at origin/dev), or pass --branch <another name>.`)
    }
  }
  try {
    pkg.version = version
    writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n")
    const changelogPath = path.join(cwd, "CHANGELOG.md")
    const changelog = existsSync(changelogPath) ? readFileSync(changelogPath, "utf8") : ""
    writeFileSync(changelogPath, withEntry(changelog, changelogEntry({ version, date: today, lines, base: startSha }), pkg.name ?? "Changelog"))
    git(cwd, ["add", "package.json", "CHANGELOG.md"])
    git(cwd, ["commit", "--quiet", "-m", `release: v${version}`])
  } catch (e) {
    // Back where it started, the branch gone.
    try {
      git(cwd, ["reset", "--quiet", "--hard", startSha])
      if (!inPlace) {
        git(cwd, ["switch", "--quiet", ...(startRef === "HEAD" ? ["--detach", startSha] : [startRef])])
        git(cwd, ["branch", "--quiet", "-D", branch])
      }
    } catch {
      // The message below says enough.
    }
    throw new Error(`the release commit failed, so nothing is kept: ${String(e?.stderr || e?.message || e).trim().split("\n")[0]}`, { cause: e })
  }

  let remote = null
  try {
    remote = git(cwd, ["remote", "get-url", "origin"])
  } catch {
    // no origin: no links to print
  }
  const repo = githubRepoUrl(remote)
  const result = {
    version,
    lines,
    branch,
    pushed: false,
    url: null,
    intoDevUrl: repo ? `${repo}/compare/dev...${branch}?expand=1` : null,
    toMainUrl: repo ? `${repo}/compare/main...dev?expand=1` : null,
  }
  if (!pr) return result

  const body = [
    `The release of v${version}: \`package.json\`'s version and this \`CHANGELOG.md\` entry, written by \`create-grist-widget release ${bump}\`.`,
    "",
    // An @name in a commit subject would notify someone when the pull request opens.
    ...lines.map((l) => `- ${l.replace(/@(?=\w)/g, "@\u200d")}`),
    "",
    `Once this is merged into \`dev\`, the \`dev\` → \`main\` pull request is the release: merging it publishes \`/v${version}/\` and \`/latest/\`.${result.toMainUrl ? ` Open it: ${result.toMainUrl}` : ""}`,
  ].join("\n")
  const { pushed, url, error } = pushAndOpenPr(run, { branch, title: `release: v${version}`, body })
  if (!pushed) throw new Error(`the release commit is on ${branch}, but ${error}`)
  return { ...result, pushed, url }
}
