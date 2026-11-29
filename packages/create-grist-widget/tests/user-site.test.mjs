import { spawnSync } from "node:child_process"
import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { plan, userSiteProblem } from "../src/deploy.mjs"
import { releaseCheckArgs } from "../src/release-check.mjs"
import { verifyArgs } from "../src/verify-release.mjs"

// A repository named <owner>.github.io is the account's own Pages site, at
// the domain's root: the deploy, which builds under /<repo>/ and writes a
// root page, refuses it, and so do the checks that would read it.
describe("a repository named <owner>.github.io", () => {
  it("is the account's own site, whatever the case; any other name is a widget's", () => {
    expect(userSiteProblem("Owner/owner.github.io")).toMatch(/account's own GitHub Pages site.*https:\/\/owner\.github\.io\//)
    expect(userSiteProblem("owner/OWNER.github.io")).toMatch(/home page/)
    // A new repository is the advice; a rename only for a repository that holds nothing but the widget.
    expect(userSiteProblem("owner/owner.github.io")).toMatch(/Move the widget to a new repository.*Rename this one only if it holds nothing but the widget/)
    expect(userSiteProblem("owner/someone.github.io")).toBeNull() // another account's name: a project site, under /someone.github.io/
    expect(userSiteProblem("owner/my-widget")).toBeNull()
    expect(userSiteProblem(undefined)).toBeNull()
  })

  it("the deploy's plan refuses it before any build", () => {
    const pkg = mkdtempSync(path.join(tmpdir(), "user-site-"))
    writeFileSync(path.join(pkg, "package.json"), JSON.stringify({ name: "w", version: "0.1.0" }))
    const cwd = process.cwd()
    process.chdir(pkg)
    try {
      expect(() => plan(path.join(pkg, "site"), "owner.github.io", "push", "refs/heads/main", { ownerRepo: "owner/owner.github.io" })).toThrow(/home page/)
      expect(plan(path.join(pkg, "site"), "w", "push", "refs/heads/dev", { ownerRepo: "owner/w" })).toMatchObject({ context: "dev", base: "/w/dev/" })
    } finally {
      process.chdir(cwd)
    }
  })

  it("release-check and verify-release --pages refuse it too", () => {
    expect(() => releaseCheckArgs([], { GITHUB_REPOSITORY: "owner/owner.github.io" })).toThrow(/release-check: .*home page/)
    expect(() => verifyArgs(["--pages", "owner/owner.github.io", "--version", "0.1.0"])).toThrow(/verify-release: .*home page/)
    expect(verifyArgs(["--pages", "owner/w", "--version", "0.1.0"]).release).toBe("https://owner.github.io/w/v0.1.0/")
  })
})

// The deploy's bin, as the workflow runs it.
describe("grist-widget-deploy on <owner>.github.io", () => {
  const bin = path.join(import.meta.dirname, "..", "bin", "grist-widget-deploy.mjs")
  const deploy = (args, env = {}) => {
    const cwd = mkdtempSync(path.join(tmpdir(), "user-site-bin-"))
    writeFileSync(path.join(cwd, "package.json"), JSON.stringify({ name: "w", version: "0.1.0" }))
    const base = { ...process.env }
    delete base.GITHUB_REPOSITORY
    return spawnSync(process.execPath, [bin, ...args], { cwd, encoding: "utf8", env: { ...base, ...env } })
  }
  const planArgs = ["plan", "--site", "site", "--event", "push", "--ref", "refs/heads/main"]

  it("refuses from GITHUB_REPOSITORY, with a ::error and exit 1, before plan, place, remove, finalize or reset-branches", () => {
    for (const cmd of ["plan", "place", "remove", "finalize", "reset-branches"]) {
      const r = deploy([cmd, "--site", "site", "--repo", "owner.github.io"], { GITHUB_REPOSITORY: "Owner/OWNER.GitHub.IO" })
      expect([cmd, r.status]).toEqual([cmd, 1])
      expect(r.stderr).toMatch(/^::error title=Deploy refused::Owner\/OWNER\.GitHub\.IO is the account's own GitHub Pages site/m)
    }
  })

  it("neither --owner-repo nor --repo alone gets past it; a bare --owner-repo is a usage error", () => {
    expect(deploy([...planArgs, "--repo", "owner.github.io", "--owner-repo", "other/x"], { GITHUB_REPOSITORY: "owner/w" }).status).toBe(1)
    expect(deploy([...planArgs, "--repo", "w", "--owner-repo", "owner/owner.github.io"]).status).toBe(1)
    expect(deploy([...planArgs, "--repo", "w", "--owner-repo"]).status).toBe(2)
  })

  it("plans any other repository as before, and other errors aren't reported as a refusal", () => {
    const ok = deploy([...planArgs, "--repo", "w"], { GITHUB_REPOSITORY: "owner/w" })
    expect(ok.status).toBe(0)
    expect(JSON.parse(ok.stdout)).toMatchObject({ context: "release", base: "/w/v0.0.1/" })
    const cwd = mkdtempSync(path.join(tmpdir(), "user-site-bad-"))
    writeFileSync(path.join(cwd, "package.json"), "{ not json")
    const bad = spawnSync(process.execPath, [bin, ...planArgs, "--repo", "w"], { cwd, encoding: "utf8", env: { ...process.env, GITHUB_REPOSITORY: "owner/w" } })
    expect(bad.status).not.toBe(0)
    expect(bad.stderr).not.toMatch(/Deploy refused/)
  })
})
