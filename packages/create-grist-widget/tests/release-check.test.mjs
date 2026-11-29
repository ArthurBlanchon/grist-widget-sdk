import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { commitsAfterVersion, commitsSinceReleaseBase, comparableManifest, releaseBase, ownerRepoFromRemote, publishedDifferences, publishedVersions, releaseCheck, releaseCheckArgs } from "../src/release-check.mjs"

const manifest = (over = {}) =>
  JSON.stringify({ name: "W", url: "https://o.github.io/w/v0.2.1/", lastUpdatedAt: over.at ?? "2026-11-01T00:00:00Z", gristWidgetSdk: { version: "0.2.1", sdk: over.sdk ?? "0.8.0", createGristWidget: "0.8.0", channel: "release" }, ...(over.extra ?? {}) })

function write(dir, files) {
  for (const [f, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, f)), { recursive: true })
    writeFileSync(path.join(dir, f), text)
  }
}

/** A widget at `version`, and a gh-pages checkout with v0.2.1/ published. */
function setup(version = "0.2.1") {
  const root = mkdtempSync(path.join(tmpdir(), "release-check-"))
  const widget = path.join(root, "w")
  write(widget, { "package.json": JSON.stringify({ name: "w", version }) })
  const site = path.join(root, "site")
  write(site, {
    "v0.2.1/index.html": "<html>a</html>",
    "v0.2.1/assets/index-a.js": "a",
    "v0.2.1/grist-widget.json": manifest(),
    "v0.2.1/showcase-meta.json": '{"publishedAt":"x","repo":"w"}',
    // Copied from elsewhere: not this repository's release (the deploy's isGenuineRelease).
    "v0.9.0/index.html": "<html>z</html>",
    "v0.9.0/showcase-meta.json": '{"repo":"another"}',
    "latest/index.html": "<html>a</html>",
  })
  return { widget, site }
}

/** A build like v0.2.1's, with `change` applied. */
const builder = (change = {}) => async (base, out) => {
  write(out, { "index.html": "<html>a</html>", "assets/index-a.js": "a", "grist-widget.json": manifest({ at: "2026-11-29T00:00:00Z", sdk: "0.9.0" }), ...change })
}

describe("release-check", () => {
  it("reads its arguments, the repository from $GITHUB_REPOSITORY", () => {
    const env = { GITHUB_REPOSITORY: "o/w" }
    expect(releaseCheckArgs([], env)).toMatchObject({ site: "../site", repo: "w", ownerRepo: "o/w", head: "HEAD", baseRef: "origin/main" })
    expect(() => releaseCheckArgs([], {})).toThrow(/--repo/)
    // Outside Actions, git's origin names the repository: a guess would differ from the published manifest.
    expect(releaseCheckArgs([], {}, "git@github.com:Owner/my-widget.git\n")).toMatchObject({ repo: "my-widget", ownerRepo: "Owner/my-widget" })
    expect(() => releaseCheckArgs(["--repo", "w"], {})).toThrow(/--owner-repo/)
    expect(() => releaseCheckArgs(["--head", "x;rm -rf"], env)).toThrow(/--head/)
    expect(() => releaseCheckArgs(["--head", "--output=/tmp/x"], env)).toThrow(/--head/)
    expect(() => releaseCheckArgs(["--base-ref", "-x"], env)).toThrow(/--base-ref/)
    expect(() => releaseCheckArgs(["--site"], env)).toThrow(/needs a value/)
    expect(ownerRepoFromRemote("https://github.com/o/w")).toBe("o/w")
    expect(ownerRepoFromRemote("https://gitlab.com/o/w.git")).toBeNull()
  })

  it("lists the published versions, and compares builds apart from what a deploy adds", () => {
    const { site } = setup()
    expect(publishedVersions(site, "w")).toEqual(["0.2.1"])
    expect(publishedVersions(site, "another")).toEqual(["0.9.0"])
    expect(comparableManifest(manifest({ at: "later", sdk: "9.9.9" }))).toBe(comparableManifest(manifest()))
    expect(comparableManifest(manifest({ extra: { description: "new" } }))).not.toBe(comparableManifest(manifest()))
  })

  it("passes the same build at a published version: nothing to release", async () => {
    const { widget, site } = setup()
    const r = await releaseCheck({ widgetDir: widget, site, repo: "w", head: "HEAD", git: () => "", build: builder() })
    expect(r).toMatchObject({ ok: true })
    expect(r.lines.join()).toMatch(/already published/)
  })

  it("fails a changed build at a published version, naming what changed", async () => {
    const { widget, site } = setup()
    const r = await releaseCheck({ widgetDir: widget, site, repo: "w", head: "HEAD", git: () => "", build: builder({ "assets/index-a.js": "b" }) })
    expect(r.ok).toBe(false)
    expect(r.lines.join("\n")).toMatch(/differs from v0\.2\.1[\s\S]*assets\/index-a\.js[\s\S]*pnpm release/)
    const described = await releaseCheck({ widgetDir: widget, site, repo: "w", head: "HEAD", git: () => "", build: builder({ "grist-widget.json": manifest({ extra: { description: "new" } }) }) })
    expect(described.lines.join()).toMatch(/grist-widget\.json/)
  })

  it("builds with the release's base", async () => {
    const { widget, site } = setup()
    let seen
    await releaseCheck({ widgetDir: widget, site, repo: "w", head: "HEAD", git: () => "", build: async (base, out) => ((seen = base), builder()(base, out)) })
    expect(seen).toBe("/w/v0.2.1/")
  })

  it("passes a new version whose commit comes last, and fails one with commits after it", async () => {
    const { widget, site } = setup("0.2.2")
    const git = (after) => (args) => (args[0] === "log" && args.includes("-G") ? "abc1234567\n" : after)
    expect(await releaseCheck({ widgetDir: widget, site, repo: "w", head: "h", git: git(""), build: builder() })).toEqual({ ok: true, lines: ["Merging publishes v0.2.2."] })
    const late = await releaseCheck({ widgetDir: widget, site, repo: "w", head: "h", git: git("def123 fix: a typo\n"), build: builder() })
    expect(late.ok).toBe(false)
    expect(late.lines.join("\n")).toMatch(/a commit comes after the one that set it \(abc1234\)[\s\S]*def123 fix: a typo/)
  })

  it("fails a new version lower than the newest published: latest/ would go back", async () => {
    const { widget, site } = setup("0.1.5")
    const r = await releaseCheck({ widgetDir: widget, site, repo: "w", head: "h", git: () => "", build: builder() })
    expect(r.ok).toBe(false)
    expect(r.lines.join()).toMatch(/lower than v0\.2\.1/)
  })

  it("refuses a gh-pages checkout inside the widget's folder, where the build reads it", async () => {
    const { widget } = setup()
    const r = await releaseCheck({ widgetDir: widget, site: path.join(widget, "site"), repo: "w", head: "HEAD", git: () => "", build: builder() })
    expect(r.ok).toBe(false)
    expect(r.lines.join()).toMatch(/inside the widget's folder/)
  })

  it("leaves out the commits main already has", () => {
    const calls = []
    const git = (args) => (calls.push(args), args.includes("-G") ? "abc\n" : "")
    commitsAfterVersion(git, "h", "origin/main")
    expect(calls[1]).toEqual(["log", "--no-merges", "--format=%h %s", "abc..h", "^origin/main"])
    commitsAfterVersion(git, "h")
    expect(calls[3]).toEqual(["log", "--no-merges", "--format=%h %s", "abc..h"])
  })

  it("passes when nothing is published yet", async () => {
    const { widget } = setup()
    const r = await releaseCheck({ widgetDir: widget, site: path.join(path.dirname(widget), "no-site"), repo: "w", head: "HEAD", git: () => "", build: builder() })
    expect(r).toEqual({ ok: true, lines: ["Nothing is published yet: merging publishes the first release."] })
  })

  it("leaves out showcase-meta.json and version.json only", () => {
    const a = mkdtempSync(path.join(tmpdir(), "a-"))
    const b = mkdtempSync(path.join(tmpdir(), "b-"))
    write(a, { "index.html": "x" })
    write(b, { "index.html": "x", "showcase-meta.json": "{}", "version.json": "{}", "extra.js": "" })
    expect(publishedDifferences(a, b)).toEqual(["extra.js"])
  })
})

// A release pull request squash- or rebase-merged into dev puts its commit
// after whatever reached dev while it was open: the base its changelog entry
// records still finds those (the #153 review).
describe("release-check: commits that reached dev after the release branch was cut", () => {
  const run = (cwd) => (args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
  function repo() {
    const cwd = mkdtempSync(path.join(tmpdir(), "release-base-"))
    const git = run(cwd)
    git(["init", "--quiet", "-b", "main"])
    git(["config", "user.name", "t"])
    git(["config", "user.email", "t@example.com"])
    const commit = (file, text, message) => {
      writeFileSync(path.join(cwd, file), text)
      git(["add", file])
      git(["commit", "--quiet", "-m", message])
      return git(["rev-parse", "HEAD"]).trim()
    }
    commit("package.json", JSON.stringify({ name: "w", version: "0.1.0" }), "release: v0.1.0")
    git(["switch", "--quiet", "-c", "dev"])
    commit("a.txt", "a", "feat: a")
    const base = git(["rev-parse", "HEAD"]).trim()
    return { cwd, git, commit, base }
  }
  const release = (r) => {
    r.git(["switch", "--quiet", "-c", "release/v0.1.1", r.base])
    writeFileSync(path.join(r.cwd, "CHANGELOG.md"), `# w\n\n## 0.1.1 — 2026-11-29\n\n<!-- release-base: ${r.base} -->\n\n- feat: a\n`)
    writeFileSync(path.join(r.cwd, "package.json"), JSON.stringify({ name: "w", version: "0.1.1" }))
    r.git(["add", "CHANGELOG.md", "package.json"])
    r.git(["commit", "--quiet", "-m", "release: v0.1.1"])
    r.git(["switch", "--quiet", "dev"])
  }
  const check = (r) => {
    const { versionCommit, after } = commitsAfterVersion((a) => r.git(a), "dev", "main")
    return { after, ...commitsSinceReleaseBase((a) => r.git(a), "dev", "0.1.1", versionCommit, "main") }
  }

  it("reads the base from the version's entry only", () => {
    const log = "# w\n\n## 0.1.1 — d\n\n<!-- release-base: abc1234 -->\n\n- x\n\n## 0.1.0 — d\n\n<!-- release-base: def5678 -->\n"
    expect(releaseBase(log, "0.1.1")).toBe("abc1234")
    expect(releaseBase(log, "0.1.0")).toBe("def5678")
    expect(releaseBase("# w\n\n## 0.1.1 — d\n\n- x\n", "0.1.1")).toBeNull()
  })

  it("a squash merge after another change: commitsAfterVersion is blind, the base isn't", () => {
    const r = repo()
    release(r)
    r.commit("b.txt", "b", "feat: b")
    r.git(["merge", "--quiet", "--squash", "release/v0.1.1"])
    r.git(["commit", "--quiet", "-m", "release: v0.1.1 (#5)"])
    const c = check(r)
    expect(c.after).toEqual([])
    expect(c.unlisted.map((l) => l.replace(/^\S+ /, ""))).toEqual(["feat: b"])
  })

  it("nothing in between: a squash, a merge commit or a rebase all pass", () => {
    for (const how of ["squash", "merge", "rebase"]) {
      const r = repo()
      release(r)
      if (how === "squash") {
        r.git(["merge", "--quiet", "--squash", "release/v0.1.1"])
        r.git(["commit", "--quiet", "-m", "release: v0.1.1 (#5)"])
      } else if (how === "merge") r.git(["merge", "--quiet", "--no-ff", "-m", "Merge pull request #5 from o/release/v0.1.1", "release/v0.1.1"])
      else r.git(["merge", "--quiet", "--ff-only", "release/v0.1.1"])
      const c = check(r)
      expect([how, c.after, c.unlisted]).toEqual([how, [], []])
    }
  })

  it("a tweak to the changelog on the release branch, merged with a merge commit, doesn't count", () => {
    const r = repo()
    release(r)
    r.git(["switch", "--quiet", "release/v0.1.1"])
    r.commit("CHANGELOG.md", `# w\n\n## 0.1.1 — 2026-11-29\n\n<!-- release-base: ${r.base} -->\n\n- feat: a, worded better\n`, "docs: the changelog's wording")
    r.git(["switch", "--quiet", "dev"])
    r.git(["merge", "--quiet", "--no-ff", "-m", "Merge pull request #5 from o/release/v0.1.1", "release/v0.1.1"])
    expect(check(r)).toMatchObject({ after: [], unlisted: [] })
  })

  it("a base outside the history fails, rather than passing unchecked", () => {
    const r = repo()
    writeFileSync(path.join(r.cwd, "CHANGELOG.md"), "# w\n\n## 0.1.1 — d\n\n<!-- release-base: 0123456789abcdef0123456789abcdef01234567 -->\n")
    writeFileSync(path.join(r.cwd, "package.json"), JSON.stringify({ name: "w", version: "0.1.1" }))
    r.git(["add", "CHANGELOG.md", "package.json"])
    r.git(["commit", "--quiet", "-m", "release: v0.1.1"])
    expect(check(r).unlisted).toBeNull()
  })
})
