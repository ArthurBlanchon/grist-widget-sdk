import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { commitsAfterVersion, comparableManifest, ownerRepoFromRemote, publishedDifferences, publishedVersions, releaseCheck, releaseCheckArgs } from "../src/release-check.mjs"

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
