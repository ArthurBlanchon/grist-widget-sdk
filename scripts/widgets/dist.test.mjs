import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import { compareVersions, declaredVersions, latestVersion, majorChannels, releasedVersions, strayFiles, supersededVersions, unreleased } from "./dist.mjs"

test("versions compare as numbers, not text", () => {
  assert.equal(compareVersions("0.10.0", "0.9.9"), 1)
  assert.equal(compareVersions("1.0.0", "1.0.0"), 0)
  assert.equal(latestVersion(["0.2.0", "0.10.1", "0.9.0"]), "0.10.1")
  assert.equal(latestVersion([]), null)
  assert.throws(() => compareVersions("1.0", "1.0.0"))
})

test("released versions are the directories with an index.html", () => {
  const dist = mkdtempSync(join(tmpdir(), "dist-"))
  for (const v of ["0.1.0", "0.2.0"]) {
    mkdirSync(join(dist, "kanban-board", v), { recursive: true })
    writeFileSync(join(dist, "kanban-board", v, "index.html"), "")
  }
  mkdirSync(join(dist, "kanban-board", "0.3.0"))
  assert.deepEqual(releasedVersions(dist), { "kanban-board": ["0.1.0", "0.2.0"] })
  assert.deepEqual(releasedVersions(join(dist, "missing")), {})
})

test("unreleased lists the declared versions missing from the release branch", () => {
  assert.deepEqual(unreleased({ a: "0.2.0", b: "0.1.0" }, { a: ["0.1.0"], b: ["0.1.0"] }), [{ slug: "a", version: "0.2.0" }])
})

test("every catalog widget declares an x.y.z version", () => {
  const versions = declaredVersions(new URL("../../widgets", import.meta.url).pathname)
  assert.ok(Object.keys(versions).length > 0)
})

test("each major's channel is its newest version, so a new major never reaches it", () => {
  assert.deepEqual(majorChannels(["0.1.0", "0.2.1", "1.0.0", "0.10.0", "1.2.0", "2.0.0"]), { v0: "0.10.0", v1: "1.2.0", v2: "2.0.0" })
  assert.deepEqual(majorChannels(["0.1.0"]), { v0: "0.1.0" })
  assert.deepEqual(majorChannels([]), {})
  // Every other version leads to its own major's, never to a newer major.
  assert.deepEqual(supersededVersions(["0.1.0", "0.10.0", "0.9.0", "1.0.0", "1.2.0", "2.0.0"]), { "0.1.0": "v0", "0.9.0": "v0", "1.0.0": "v1" })
})

test("a widget's build ships its index.html and the listed types, nothing else", () => {
  const paths = ["index.html", "assets/index-Ab.js", "assets/w.mjs", "assets/a.css", "a.json", "CHANGELOG.md", "ATTRIBUTION.md", "THIRD_PARTY.txt", "x.geojson", "assets/f.woff2", "assets/i.png", "assets/m.wasm"]
  assert.deepEqual(strayFiles(paths), [])
  const refused = ["assets/a.html", "a.htm", "b.svg", "c.svgz", "d.xml", "e.xhtml", "f.xsl", "route.gpx", "places.kml", "g.rdf", "h.mml", "LICENSE", "sub/index.html", "INDEX.HTML", "x.JS"]
  assert.deepEqual(strayFiles([...paths, ...refused]), refused)
})
