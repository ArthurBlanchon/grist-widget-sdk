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
