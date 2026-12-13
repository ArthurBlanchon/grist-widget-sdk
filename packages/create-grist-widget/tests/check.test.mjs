import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"

import { releasedBuild } from "../src/check.mjs"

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
