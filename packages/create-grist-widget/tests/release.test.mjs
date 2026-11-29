import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import {
  changelogEntry,
  changelogLines,
  githubRepoUrl,
  logSubjects,
  nextVersion,
  releaseArgs,
  releaseRefusal,
  runRelease,
  withEntry,
} from "../src/release.mjs"

describe("nextVersion", () => {
  it("bumps patch, minor and major, dropping a pre-release suffix", () => {
    expect(nextVersion("0.2.0", "patch")).toBe("0.2.1")
    expect(nextVersion("0.2.3", "minor")).toBe("0.3.0")
    expect(nextVersion("0.2.3", "major")).toBe("1.0.0")
    expect(nextVersion("1.0.0-rc.1", "patch")).toBe("1.0.1")
  })

  it("refuses a version or bump it doesn't know", () => {
    expect(() => nextVersion("latest", "patch")).toThrow(/not x\.y\.z/)
    expect(() => nextVersion("1.0.0", "huge")).toThrow(/patch, minor or major/)
  })
})

describe("the changelog", () => {
  it("keeps the merged changes, not merges or earlier release commits", () => {
    expect(
      changelogLines([
        "feat: a timeline view (#21)",
        "Merge pull request #20 from owner/dev",
        "release: v0.2.0",
        "chore: release 0.1.0",
        "chore(deps): bump vite (#19)",
        "",
      ])
    ).toEqual(["feat: a timeline view (#21)", "chore(deps): bump vite (#19)"])
  })

  it("takes a pull request merged with a merge commit under its title", () => {
    const raw = "Merge pull request #24 from owner/update/create-grist-widget-0.9.0\x1fcreate-grist-widget and grist-widget-sdk 0.9.0\n\nmore\x1e\nfeat: squashed (#23)\x1f\x1e\nMerge branch 'main' into dev\x1f\x1e\nMerge pull request #22 from owner/x\x1f\x1e"
    expect(changelogLines(logSubjects(raw))).toEqual(["create-grist-widget and grist-widget-sdk 0.9.0 (#24)", "feat: squashed (#23)"])
    // The release pull request itself, merged with a merge commit, stays out.
    expect(changelogLines(logSubjects("Merge pull request #25 from owner/release/v0.3.0\x1frelease: v0.3.0\x1e"))).toEqual([])
  })

  it("puts the new entry first, under the title", () => {
    const entry = changelogEntry({ version: "0.3.0", date: "2026-11-15", lines: ["feat: x (#3)"] })
    expect(entry).toBe("## 0.3.0 — 2026-11-15\n\n- feat: x (#3)\n")
    const before = "# gantt-widget\n\n## 0.2.0 — 2026-11-12\n\n- feat: y (#2)\n"
    expect(withEntry(before, entry, "gantt-widget")).toBe(
      "# gantt-widget\n\n## 0.3.0 — 2026-11-15\n\n- feat: x (#3)\n\n## 0.2.0 — 2026-11-12\n\n- feat: y (#2)\n"
    )
  })

  it("starts a changelog that doesn't exist yet", () => {
    const entry = changelogEntry({ version: "0.1.1", date: "2026-11-15", lines: ["fix: z"] })
    expect(withEntry("", entry, "my-widget")).toBe("# my-widget\n\n## 0.1.1 — 2026-11-15\n\n- fix: z\n")
  })
})

describe("guards", () => {
  const ok = { branch: "dev", dirty: false, ahead: 0, behind: 0, hasMain: true, hasDev: true }
  it("runs clean at origin/dev, on dev or a branch of its own, once main exists", () => {
    expect(releaseRefusal(ok)).toBeNull()
    expect(releaseRefusal({ ...ok, branch: "claude/release" })).toBeNull()
    expect(releaseRefusal({ ...ok, branch: "main" })).toMatch(/not on main/)
    expect(releaseRefusal({ ...ok, dirty: true })).toMatch(/uncommitted/)
    expect(releaseRefusal({ ...ok, hasMain: false })).toMatch(/first release/)
    expect(releaseRefusal({ ...ok, hasDev: false })).toMatch(/push dev first/)
    expect(releaseRefusal({ ...ok, behind: 2 })).toMatch(/at origin\/dev.*0 commit\(s\) ahead and 2 behind/)
    expect(releaseRefusal({ ...ok, ahead: 1 })).toMatch(/1 commit\(s\) ahead/)
  })

  it("reads its arguments", () => {
    expect(releaseArgs(["minor"])).toEqual({ bump: "minor", branch: null, pr: true })
    expect(releaseArgs(["patch", "--branch", "claude/r", "--no-pr"])).toEqual({ bump: "patch", branch: "claude/r", pr: false })
    expect(() => releaseArgs([])).toThrow(/Usage/)
    expect(() => releaseArgs(["huge"])).toThrow(/Usage/)
    expect(() => releaseArgs(["minor", "--branch", "dev"])).toThrow(/not main, dev or gh-pages/)
    expect(() => releaseArgs(["minor", "--branch", "-x"])).toThrow(/branch name/)
    for (const name of ["gh-pages", "origin/dev", "refs/heads/dev", "heads/dev", "remotes/origin/x", "HEAD", ".x", "a/.b", "x.lock/y", "a."]) {
      expect(() => releaseArgs(["minor", "--branch", name]), name).toThrow(/not main, dev or gh-pages|branch name/)
    }
    expect(() => releaseArgs(["minor", "--force"])).toThrow(/unknown argument/)
  })

  it("reads the GitHub repository from an https or ssh remote", () => {
    expect(githubRepoUrl("https://github.com/owner/gantt-widget.git")).toBe("https://github.com/owner/gantt-widget")
    expect(githubRepoUrl("git@github.com:owner/gantt-widget.git")).toBe("https://github.com/owner/gantt-widget")
    expect(githubRepoUrl("https://gitlab.com/owner/x.git")).toBeNull()
  })
})

describe("runRelease", () => {
  const dirs = []
  afterEach(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true })
  })
  const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim()

  /** A widget repo whose dev has two merged changes main doesn't, pushed to a bare origin. */
  function widgetRepo() {
    const root = mkdtempSync(path.join(tmpdir(), "cgw-release-"))
    dirs.push(root)
    const origin = path.join(root, "origin.git")
    const work = path.join(root, "work")
    git(root, "init", "--quiet", "--bare", "-b", "main", origin)
    git(root, "init", "--quiet", "-b", "main", work)
    git(work, "config", "user.name", "Test")
    git(work, "config", "user.email", "test@example.com")
    writeFileSync(path.join(work, "package.json"), JSON.stringify({ name: "gantt-widget", version: "0.2.0" }, null, 2) + "\n")
    git(work, "add", ".")
    git(work, "commit", "--quiet", "-m", "release: v0.2.0")
    git(work, "remote", "add", "origin", origin)
    git(work, "push", "--quiet", "origin", "main")
    git(work, "checkout", "--quiet", "-b", "dev")
    for (const subject of ["feat: a timeline view (#21)", "fix: the week starts on Monday (#22)"]) {
      writeFileSync(path.join(work, "notes.txt"), subject)
      git(work, "add", ".")
      git(work, "commit", "--quiet", "-m", subject)
    }
    git(work, "push", "--quiet", "origin", "dev")
    return work
  }

  /** Runs git for real (the push goes to the bare origin) and stands in for gh. */
  function runner(cwd, { gh = () => "https://github.com/o/gantt-widget/pull/9\n" } = {}) {
    const calls = []
    const exec = (cmd, args) => {
      calls.push([cmd, ...args].join(" "))
      if (cmd === "gh") return gh(args)
      return execFileSync(cmd, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
    }
    return { exec, calls }
  }

  it("bumps the version and writes the changelog on release/v<version>, pushed, with its pull request into dev", () => {
    const work = widgetRepo()
    const devTip = git(work, "rev-parse", "origin/dev")
    const { exec, calls } = runner(work)
    const result = runRelease(work, "minor", { today: "2026-11-15", exec })
    expect(result).toMatchObject({ version: "0.3.0", branch: "release/v0.3.0", pushed: true, url: "https://github.com/o/gantt-widget/pull/9" })
    expect(result.lines).toEqual(["fix: the week starts on Monday (#22)", "feat: a timeline view (#21)"])
    expect(JSON.parse(readFileSync(path.join(work, "package.json"), "utf8")).version).toBe("0.3.0")
    expect(readFileSync(path.join(work, "CHANGELOG.md"), "utf8")).toBe(
      `# gantt-widget\n\n## 0.3.0 — 2026-11-15\n\n<!-- release-base: ${devTip} -->\n\n- fix: the week starts on Monday (#22)\n- feat: a timeline view (#21)\n`
    )
    expect(git(work, "rev-parse", "--abbrev-ref", "HEAD")).toBe("release/v0.3.0")
    expect(git(work, "log", "-1", "--format=%s")).toBe("release: v0.3.0")
    expect(git(work, "status", "--porcelain")).toBe("")
    // dev itself is untouched, locally and on origin; the branch is on origin.
    expect(git(work, "rev-parse", "dev")).toBe(devTip)
    expect(git(work, "ls-remote", "origin", "refs/heads/dev").split("\t")[0]).toBe(devTip)
    expect(git(work, "ls-remote", "origin", "refs/heads/release/v0.3.0")).not.toBe("")
    expect(calls.at(-1)).toMatch(/^gh pr create --base dev --head release\/v0\.3\.0 --title release: v0\.3\.0 --body .*feat: a timeline view/s)
  })

  it("from an agent's own branch at origin/dev, with --branch; --no-pr stops at the commit", () => {
    const work = widgetRepo()
    git(work, "switch", "--quiet", "-c", "claude/work")
    const { exec, calls } = runner(work)
    const result = runRelease(work, "patch", { branch: "claude/release", pr: false, exec })
    expect(result).toMatchObject({ version: "0.2.1", branch: "claude/release", pushed: false, url: null })
    expect(git(work, "rev-parse", "--abbrev-ref", "HEAD")).toBe("claude/release")
    expect(calls).toEqual([])
  })

  it("--branch naming the branch it is on commits there: an agent kept to one branch", () => {
    const work = widgetRepo()
    git(work, "switch", "--quiet", "-c", "claude/x")
    git(work, "push", "--quiet", "-u", "origin", "claude/x")
    const { exec } = runner(work)
    const result = runRelease(work, "patch", { branch: "claude/x", exec })
    expect(result).toMatchObject({ version: "0.2.1", branch: "claude/x", pushed: true })
    expect(git(work, "rev-parse", "--abbrev-ref", "HEAD")).toBe("claude/x")
    expect(git(work, "ls-remote", "origin", "refs/heads/claude/x").split("\t")[0]).toBe(git(work, "rev-parse", "HEAD"))
  })

  it("keeps an @name in a subject from notifying anyone", () => {
    const work = widgetRepo()
    writeFileSync(path.join(work, "notes.txt"), "x")
    git(work, "commit", "--quiet", "-am", "fix: thanks @someone (#23)")
    git(work, "push", "--quiet", "origin", "dev")
    const { exec, calls } = runner(work)
    runRelease(work, "patch", { exec })
    expect(calls.at(-1)).toContain("@\u200dsomeone")
  })

  it("keeps the commit and says why when the push is refused; without gh, the branch is pushed all the same", () => {
    let work = widgetRepo()
    // A branch of that name already on origin, with a commit of its own.
    git(work, "switch", "--quiet", "-c", "other")
    git(work, "commit", "--quiet", "--allow-empty", "-m", "someone else's")
    git(work, "push", "--quiet", "origin", "other:refs/heads/release/v0.3.0")
    git(work, "switch", "--quiet", "dev")
    git(work, "branch", "--quiet", "-D", "other")
    let r = runner(work)
    expect(() => runRelease(work, "minor", { exec: r.exec })).toThrow(/release commit is on release\/v0\.3\.0, but the push of release\/v0\.3\.0 was refused:[\s\S]*already be on origin/)
    expect(git(work, "log", "-1", "--format=%s")).toBe("release: v0.3.0")

    work = widgetRepo()
    r = runner(work, {
      gh: () => {
        throw new Error("gh: command not found")
      },
    })
    expect(runRelease(work, "minor", { exec: r.exec })).toMatchObject({ pushed: true, url: null })
  })

  it("refuses a branch that already exists, and leaves everything as it was", () => {
    const work = widgetRepo()
    git(work, "branch", "release/v0.3.0")
    expect(() => runRelease(work, "minor", { exec: runner(work).exec })).toThrow(/couldn't create the branch release\/v0\.3\.0/)
    expect(git(work, "rev-parse", "--abbrev-ref", "HEAD")).toBe("dev")
    expect(git(work, "status", "--porcelain")).toBe("")
  })

  it("refuses with nothing to release, on main, and away from origin/dev", () => {
    const work = widgetRepo()
    git(work, "checkout", "--quiet", "main")
    expect(() => runRelease(work, "patch")).toThrow(/not on main/)
    git(work, "checkout", "--quiet", "dev")
    writeFileSync(path.join(work, "notes.txt"), "local")
    git(work, "commit", "--quiet", "-am", "local")
    expect(() => runRelease(work, "patch")).toThrow(/at origin\/dev/)
    git(work, "reset", "--quiet", "--hard", "origin/main")
    git(work, "push", "--quiet", "--force", "origin", "dev")
    expect(() => runRelease(work, "patch")).toThrow(/nothing to release/)
  })
})
