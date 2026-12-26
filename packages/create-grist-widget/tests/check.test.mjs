import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { parseArgs, releasedBuild } from "../src/check.mjs"

function build(dir, meta) {
  mkdirSync(dir, { recursive: true })
  writeFileSync(path.join(dir, "index.html"), "<html></html>")
  if (meta) writeFileSync(path.join(dir, meta.file), JSON.stringify(meta.body))
}

describe("releasedBuild", () => {
  it("finds the newest version in a catalog's widgets-dist checkout", () => {
    const dist = mkdtempSync(path.join(tmpdir(), "dist-"))
    for (const v of ["0.2.0", "0.10.0", "0.9.1"]) build(path.join(dist, "map", v))
    mkdirSync(path.join(dist, "map", "0.11.0")) // no build in it
    expect(releasedBuild(dist, "map")).toEqual({ version: "0.10.0", dir: path.join(dist, "map", "0.10.0") })
    // A widget's one address, once it has one.
    build(path.join(dist, "map", "v0"), { file: "release.json", body: { version: "0.18.0" } })
    expect(releasedBuild(dist, "map")).toEqual({ version: "0.18.0", dir: path.join(dist, "map", "v0") })
  })

  it("finds the newest v<version> in a widget repository's gh-pages checkout", () => {
    const pages = mkdtempSync(path.join(tmpdir(), "pages-"))
    for (const v of ["v0.2.0", "v0.2.10", "v0.2.9", "latest", "dev"]) build(path.join(pages, v))
    expect(releasedBuild(pages, "gantt-widget")).toEqual({ version: "0.2.10", dir: path.join(pages, "v0.2.10") })
  })

  it("takes one released build, named by its metadata when it has some", () => {
    const one = mkdtempSync(path.join(tmpdir(), "one-"))
    build(one, { file: "showcase-meta.json", body: { version: "0.3.1" } })
    expect(releasedBuild(one, "x")).toEqual({ version: "0.3.1", dir: one })
    const bare = mkdtempSync(path.join(tmpdir(), "bare-"))
    build(bare)
    expect(releasedBuild(bare, "x")).toEqual({ version: "the baseline", dir: bare })
  })

  it("is null when there is nothing released", () => {
    expect(releasedBuild(mkdtempSync(path.join(tmpdir(), "empty-")), "x")).toBeNull()
  })
})

describe("check's default output", () => {
  // Every scaffolded widget runs `check` with no arguments, then keeps what
  // it wrote (the screenshots) and ignores it in git: a default moved alone
  // would lose them silently (if-no-files-found: ignore).
  it("is the current directory's widget, and what the template's CI keeps and git ignores", () => {
    const { dirs, out } = parseArgs([])
    expect(dirs).toEqual([])
    const template = path.resolve(import.meta.dirname, "../../../templates/grist-widget-template-vite")
    expect(readFileSync(path.join(template, ".github/workflows/ci.yml"), "utf8")).toContain(`path: widget/${out}\n`)
    expect(readFileSync(path.join(template, ".gitignore"), "utf8").split("\n")).toContain(out)
  })
})

describe("check's browser", () => {
  // Widget repositories run `check` with no --browser: it stays Chromium.
  // The comparison with a release is Chromium's pixels on both sides.
  it("is Chromium unless Firefox is asked for, and never Firefox with --baseline", () => {
    expect(parseArgs([]).browser).toBe("chromium")
    expect(parseArgs(["--browser", "firefox", "w"]).browser).toBe("firefox")
    expect(() => parseArgs(["--browser", "webkit"])).toThrow(/chromium or firefox/)
    expect(() => parseArgs(["--browser", "firefox", "--baseline", "dist"])).toThrow(/--baseline/)
  })
})
