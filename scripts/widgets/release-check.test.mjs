import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { test } from "node:test"

import { lastChange, versionsList } from "./dist.mjs"
import { checkRelease } from "./release-check.mjs"

const COMMIT = "a".repeat(40)
const LINK = Symbol("a symbolic link")
/** The map changed in this release, the Gantt chart in the one before. */
const CHANGED = { map: "0.18.1", gantt: "0.18.0" }
const release = (slug, change = {}) => JSON.stringify({ slug, version: "0.18.1", commit: COMMIT, changed: CHANGED[slug], files: [`a/${slug}-1.js`, "a/kit-1.js"], ...change })
/** A whole archive: two widgets, the files they share, one demo. widgets-dist holds the one before. */
const ARCHIVE = {
  "a/kit-1.js": "kit",
  "a/map-1.js": "map",
  "map/v0/index.html": "",
  "map/v0/saved.json": "{}",
  "map/v0/release.json": release("map"),
  "map/versions.json": versionsList({ version: "0.18.1", changed: "0.18.1" }),
  "map/demo/demo.grist": "",
  "map/demo/demo.json": "{}",
  "gantt/v0/index.html": "",
  "gantt/v0/tiles/world.json": "{}",
  "gantt/v0/release.json": release("gantt"),
  "gantt/versions.json": versionsList({ version: "0.18.1", changed: "0.18.0" }),
}
const DIST = {
  "a/gantt-1.js": "gantt",
  "a/kit-0.js": "old kit",
  "map/v0/index.html": "",
  "map/v0/release.json": release("map", { version: "0.18.0" }),
  // Not published at v0/ yet.
  "gantt/0.8.0/index.html": "",
}

/** The release check, with files added to the archive, to widgets-dist, or taken out (`null`). */
function check(t, { archive = {}, dist = {}, ...options } = {}) {
  const root = mkdtempSync(join(tmpdir(), "release-check-"))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  for (const [dir, files] of Object.entries({ archive: { ...ARCHIVE, ...archive }, dist: { ...DIST, ...dist } })) {
    for (const [path, content] of Object.entries(files)) {
      if (content === null) continue
      mkdirSync(dirname(join(root, dir, path)), { recursive: true })
      if (content === LINK) symlinkSync("/etc/passwd", join(root, dir, path))
      else writeFileSync(join(root, dir, path), content)
    }
  }
  const { accepted, problems } = checkRelease({ archive: join(root, "archive"), dist: join(root, "dist"), declared: { map: "0.18.1", gantt: "0.18.1" }, changed: CHANGED, site: "0.18.1", commit: COMMIT, ...options })
  return { accepted, problems: problems.join("\n") }
}

test("every widget whole, the files they share and a demo pass", (t) => {
  assert.deepEqual(check(t), { accepted: ["gantt@0.18.1", "map demo", "map@0.18.1"], problems: "" })
  // Built again as it was: the same file under the same name.
  assert.equal(check(t, { dist: { "a/kit-1.js": "kit" } }).problems, "")
})

test("a shared file is never changed, and a page never names one that isn't there", (t) => {
  assert.match(check(t, { dist: { "a/kit-1.js": "another" } }).problems, /^a\/kit-1\.js: widgets-dist has it with another content/)
  assert.match(check(t, { archive: { "a/kit-1.js": null } }).problems, /^map\/v0: loads a\/kit-1\.js, which neither/)
  assert.match(check(t, { archive: { "map/v0/release.json": release("map", { files: undefined }) } }).problems, /^map\/v0: loads nothing it names/)
})

test("a widget missing, or in part, is refused: its folder takes the place of the one there", (t) => {
  assert.match(check(t, { archive: { "gantt/v0/index.html": null } }).problems, /^gantt\/v0: no index\.html/)
  assert.match(check(t, { archive: { "gantt/v0/release.json": null } }).problems, /^gantt\/v0\/release\.json: missing or not JSON/)
})

test("each widget's list of versions names the one released, and nothing else", (t) => {
  assert.equal(versionsList({ version: "0.18.1", released: "2026-12-26", changed: "0.18.0" }), '[\n  {\n    "version": "0.18.1",\n    "publishedAt": "2026-12-26",\n    "path": "v0/",\n    "changed": "0.18.0"\n  }\n]\n')
  assert.match(check(t, { archive: { "map/versions.json": null } }).problems, /^map\/versions\.json: missing/)
  assert.match(check(t, { archive: { "map/versions.json": versionsList({ version: "0.18.2" }) } }).problems, /^map\/versions\.json: missing, or it doesn't name 0\.18\.1 alone/)
  assert.match(check(t, { archive: { "map/versions.json": versionsList({ version: "0.18.1" }) } }).problems, /^map\/versions\.json: missing/)
  assert.match(check(t, { archive: { "other/versions.json": "[]" } }).problems, /^other\/versions\.json: other is not a declared widget/)
})

test("each widget says the last version that changed it, as its changelog has it", (t) => {
  const entry = (version, text) => `## ${version} (2026-12-27)\n\n${text}\n\n`
  const same = "No changes in this release."
  assert.equal(lastChange(`# Changelog\n\n${entry("0.18.2", same)}${entry("0.18.1", "### Patch Changes\n\n- A fix.")}${entry("0.18.0", "- Old.")}`), "0.18.1")
  assert.equal(lastChange(`# Changelog\n\n${entry("0.18.0", same)}`), undefined)
  const said = (changed) => check(t, { archive: { "gantt/v0/release.json": release("gantt", { changed }), "gantt/versions.json": versionsList({ version: "0.18.1", changed }) } }).problems
  assert.match(said(undefined), /^gantt\/v0\/release\.json: last changed in undefined, and its CHANGELOG\.md says 0\.18\.0/)
  assert.match(said("0.18.1"), /^gantt\/v0\/release\.json: last changed in 0\.18\.1, and its CHANGELOG\.md says 0\.18\.0/)
  assert.match(check(t, { changed: {} }).problems, /last changed in 0\.18\.1, and its CHANGELOG\.md says undefined/)
})

test("a version that isn't the site's, isn't above the one released, or was built from elsewhere is refused", (t) => {
  assert.match(check(t, { site: "0.18.2" }).problems, /map: the commit declares 0\.18\.1, and the site 0\.18\.2/)
  assert.match(check(t, { dist: { "map/v0/release.json": release("map") } }).problems, /^map\/v0: widgets-dist has 0\.18\.1 already/)
  assert.match(check(t, { dist: { "map/v0/release.json": release("map", { version: "0.19.0" }) } }).problems, /^map\/v0: widgets-dist has 0\.19\.0 already/)
  assert.match(check(t, { archive: { "map/v0/release.json": release("map", { commit: "b".repeat(40) }) } }).problems, /^map\/v0\/release\.json: names map@0\.18\.1 from b+, not/)
  assert.match(check(t, { archive: { "map/v0/release.json": release("gantt") } }).problems, /^map\/v0\/release\.json: names gantt@/)
})

test("routing files, dotfiles, links and anything else a build doesn't ship are refused", (t) => {
  const refused = {
    "map/v0/_redirects": /routing file/,
    "map/v0/.env": /a dotfile/,
    "_worker.js": /routing file/,
    "map/v0/link": /neither a file nor a directory/,
    "map/README.md": /neither a widget's/,
    // A version's own folder is of before: nothing is added there.
    "map/0.18.1/index.html": /neither a widget's/,
    "nope/demo/demo.json": /nope is not a declared widget/,
    "nope/v0/index.html": /nope is not a declared widget/,
    "constructor/v0/index.html": /constructor is not a declared widget/,
    // A page other than the widget's would carry no policy.
    "a/index.html": /not a type a widget's build ships/,
    "a/icon.svg": /not a type a widget's build ships/,
    "map/v0/frame.html": /not a type a widget's build ships/,
    "map/v0/tiles/index.html": /not a type a widget's build ships/,
    "map/v0/route.gpx": /not a type a widget's build ships/,
  }
  const { problems } = check(t, { archive: Object.fromEntries(Object.keys(refused).map((path) => [path, path.endsWith("link") ? LINK : ""])) })
  for (const [path, why] of Object.entries(refused)) assert.match(problems.split("\n").filter((p) => p.startsWith(`${path}: `)).join("\n"), why)
  assert.equal(check(t, { declared: { map: "0.18.1", gantt: "0.18.1", "foo--bar": "0.18.1" }, archive: { "foo--bar/v0/index.html": "", "foo--bar/v0/release.json": release("foo--bar", { files: ["a/kit-1.js"] }) } }).problems.split("\n")[0], "foo--bar/v0/index.html: foo--bar is not a declared widget")
})
