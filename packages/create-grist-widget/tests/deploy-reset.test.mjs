import { execFileSync } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import { resetBranchesIfFirstRelease } from "../src/deploy.mjs"

// The first release's reset never loses the widget's own work (ADR 0026,
// decision 4): it deletes or force-resets only branches whose history is
// unrelated to main's, as a "Use this template" copy inherits them.
describe("resetBranchesIfFirstRelease", () => {
  const dirs = []
  afterEach(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true })
  })
  const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim()
  const commit = (cwd, file, text, message) => {
    writeFileSync(path.join(cwd, file), text)
    git(cwd, "add", file)
    git(cwd, "commit", "--quiet", "-m", message)
  }
  const sha = (origin, ref) => git(origin, "rev-parse", `refs/heads/${ref}`)
  const heads = (origin) => git(origin, "for-each-ref", "--format=%(refname:short)", "refs/heads").split("\n").sort()

  /** A bare origin whose main holds a scaffold at 0.0.1; `seed(work)` adds branches. Returns the workflow's shallow checkout of main. */
  function repo(seed = () => {}) {
    const root = mkdtempSync(path.join(tmpdir(), "cgw-reset-"))
    dirs.push(root)
    const origin = path.join(root, "origin.git")
    const work = path.join(root, "work")
    git(root, "init", "--quiet", "--bare", "-b", "main", origin)
    git(root, "init", "--quiet", "-b", "main", work)
    git(work, "config", "user.name", "t")
    git(work, "config", "user.email", "t@example.com")
    commit(work, "package.json", JSON.stringify({ name: "w", version: "0.0.1" }, null, 2) + "\n", "scaffold")
    commit(work, "notes.txt", "1", "a second commit")
    git(work, "remote", "add", "origin", origin)
    git(work, "push", "--quiet", "origin", "main")
    seed(work)
    const ci = path.join(root, "ci")
    execFileSync("git", ["clone", "--quiet", "--depth", "1", "--branch", "main", `file://${origin}`, ci])
    git(ci, "config", "user.name", "github-actions[bot]")
    git(ci, "config", "user.email", "bot@example.com")
    return { origin, ci }
  }
  const orphan = (work, name) => {
    git(work, "switch", "--quiet", "--orphan", name)
    commit(work, "other.txt", name, `${name}: the source template's`)
    git(work, "push", "--quiet", "origin", name)
    git(work, "switch", "--quiet", "main")
  }

  it("a CLI scaffold: dev at main moves with main, nothing deleted", () => {
    const { origin, ci } = repo((work) => git(work, "push", "--quiet", "origin", "main:refs/heads/dev"))
    const res = resetBranchesIfFirstRelease(ci, undefined, undefined, undefined)
    expect(res).toMatchObject({ dev: "fast-forwarded", deletedBranches: [], keptBranches: [] })
    expect(sha(origin, "dev")).toBe(sha(origin, "main"))
  })

  it("a template copy: inherited branches with unrelated histories go, dev is reset to main", () => {
    const { origin, ci } = repo((work) => {
      orphan(work, "dev")
      orphan(work, "canary/latest")
    })
    const res = resetBranchesIfFirstRelease(ci, undefined, undefined, undefined)
    expect(res).toMatchObject({ dev: "reset", deletedBranches: ["canary/latest"] })
    expect(heads(origin)).toEqual(["dev", "main"])
    expect(sha(origin, "dev")).toBe(sha(origin, "main"))
  })

  it("keeps work: a dev with commits of its own, and a branch from main", () => {
    let devTip
    let agentTip
    const { origin, ci } = repo((work) => {
      git(work, "switch", "--quiet", "-c", "dev")
      commit(work, "notes.txt", "2", "work on dev")
      git(work, "push", "--quiet", "origin", "dev")
      devTip = git(work, "rev-parse", "HEAD")
      git(work, "switch", "--quiet", "-c", "claude/feature", "main~1")
      commit(work, "feature.txt", "x", "an agent's work")
      git(work, "push", "--quiet", "origin", "claude/feature")
      agentTip = git(work, "rev-parse", "HEAD")
      git(work, "switch", "--quiet", "main")
    })
    const res = resetBranchesIfFirstRelease(ci, undefined, undefined, undefined)
    expect(res).toMatchObject({ dev: "kept", devReset: false, deletedBranches: [], keptBranches: ["claude/feature"] })
    expect(sha(origin, "dev")).toBe(devTip)
    expect(sha(origin, "claude/feature")).toBe(agentTip)
  })

  it("keeps work on an inherited dev, and an orphan branch with a history", () => {
    let devTip
    const { origin, ci } = repo((work) => {
      git(work, "switch", "--quiet", "--orphan", "dev")
      commit(work, "other.txt", "t", "dev: the source template's")
      commit(work, "other.txt", "mine", "the owner's work on the inherited dev")
      git(work, "push", "--quiet", "origin", "dev")
      devTip = git(work, "rev-parse", "HEAD")
      git(work, "switch", "--quiet", "--orphan", "docs")
      commit(work, "d.txt", "1", "docs 1")
      commit(work, "d.txt", "2", "docs 2")
      git(work, "push", "--quiet", "origin", "docs")
      git(work, "switch", "--quiet", "main")
    })
    const res = resetBranchesIfFirstRelease(ci, undefined, undefined, undefined)
    expect(res).toMatchObject({ dev: "kept", devKeptBecause: "own-commits", deletedBranches: [], keptBranches: ["docs"] })
    expect(sha(origin, "dev")).toBe(devTip)
  })

  it("creates dev when there is none", () => {
    const { origin, ci } = repo()
    expect(resetBranchesIfFirstRelease(ci, undefined, undefined, undefined)).toMatchObject({ dev: "created" })
    expect(sha(origin, "dev")).toBe(sha(origin, "main"))
  })
})
