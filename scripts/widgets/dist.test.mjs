import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { test } from "node:test"

import { changelogEntries, WIDGETS_DIR } from "./check-widgets.mjs"
import { compareVersions, declaredVersions, latestVersion, releasedWidgets, strayFiles } from "./dist.mjs"
import { addShared } from "./release.mjs"

/** A folder holding `files`, `{ path: text }`. */
function folder(t, files) {
  const dir = mkdtempSync(join(tmpdir(), "dist-"))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), text)
  }
  return dir
}

test("versions compare as numbers, not text", () => {
  assert.equal(compareVersions("0.10.0", "0.9.9"), 1)
  assert.equal(compareVersions("1.0.0", "1.0.0"), 0)
  assert.equal(latestVersion(["0.2.0", "0.10.1", "0.9.0"]), "0.10.1")
  assert.equal(latestVersion([]), null)
  assert.throws(() => compareVersions("1.0", "1.0.0"))
})

test("a widget's newest version is the one at its address; before the first publication there, its highest number", (t) => {
  const dist = folder(t, {
    "a/kit-1.js": "",
    "gantt/0.9.0/index.html": "",
    "gantt/0.10.0/index.html": "",
    "gantt/0.11.0/leftover.js": "",
    "gantt/demo/demo.json": "{}",
    "map/0.5.2/index.html": "",
    "map/v0/index.html": "",
    "map/v0/release.json": '{ "version": "0.18.0" }',
  })
  assert.deepEqual(releasedWidgets(dist), { gantt: { version: "0.10.0", dir: "gantt/0.10.0" }, map: { version: "0.18.0", dir: "map/v0" } })
  assert.deepEqual(releasedWidgets(join(dist, "missing")), {})
  assert.deepEqual(releasedWidgets(null), {})
})

test("a name or a version that isn't one is refused, not repeated: the approval brief shows both, and the build writes them", (t) => {
  const read = (slug, version) => releasedWidgets(folder(t, { [`${slug}/v0/index.html`]: "", [`${slug}/v0/release.json`]: JSON.stringify({ version }) }))
  assert.throws(() => read("map", "0.18.0** |\n\n**Nothing to look at, approve**"), { message: "map/v0/release.json: its version isn't x.y.z" })
  assert.throws(() => read("map"), /isn't x\.y\.z/)
  assert.throws(() => read("map |\n\n**approve**", "0.18.0"), { message: "a widget's folder isn't named by a slug (lowercase words joined by single hyphens)" })
})

test("a release adds the shared files that are new, and never changes one a page may still load", (t) => {
  const built = folder(t, { "a/kit-2.js": "new kit", "a/libs-1.js": "libs" })
  const dist = folder(t, { "a/kit-1.js": "kit", "a/libs-1.js": "libs" })
  addShared(built, dist)
  assert.deepEqual(readdirSync(join(dist, "a")).sort(), ["kit-1.js", "kit-2.js", "libs-1.js"])
  writeFileSync(join(dist, "a/libs-1.js"), "other libs")
  assert.throws(() => addShared(built, dist), /a\/libs-1\.js: released with another content/)
})

test("every catalog widget declares an x.y.z version", () => {
  const versions = declaredVersions(WIDGETS_DIR)
  assert.ok(Object.keys(versions).length > 0)
})

// A document may still open a widget at the number it had on that day: the site
// has a page there for each number of the changelog (build-site.mjs).
test("a changelog keeps every number its widget had an address at", () => {
  const before = Object.keys(declaredVersions(WIDGETS_DIR)).flatMap((slug) =>
    changelogEntries(readFileSync(join(WIDGETS_DIR, slug, "CHANGELOG.md"), "utf8")).filter(([version]) => compareVersions(version, "0.18.0") < 0),
  )
  assert.equal(before.length, 239)
})

test("a widget's build ships its index.html and the listed types, nothing else", () => {
  const paths = ["index.html", "assets/index-Ab.js", "assets/w.mjs", "assets/a.css", "a.json", "CHANGELOG.md", "ATTRIBUTION.md", "THIRD_PARTY.txt", "x.geojson", "assets/f.woff2", "assets/i.png", "assets/m.wasm"]
  assert.deepEqual(strayFiles(paths), [])
  const refused = ["assets/a.html", "a.htm", "b.svg", "c.svgz", "d.xml", "e.xhtml", "f.xsl", "route.gpx", "places.kml", "g.rdf", "h.mml", "LICENSE", "sub/index.html", "INDEX.HTML", "x.JS"]
  assert.deepEqual(strayFiles([...paths, ...refused]), refused)
})
