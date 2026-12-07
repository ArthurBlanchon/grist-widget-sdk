import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { test } from "node:test"

import { checkRelease } from "./release-check.mjs"

const COMMIT = "a".repeat(40)
const declared = { map: "1.2.0", "kanban-board": "0.3.1" }

function setup(files, distDirs = []) {
  const root = mkdtempSync(join(tmpdir(), "release-check-"))
  const archive = join(root, "archive")
  const dist = join(root, "dist")
  mkdirSync(archive)
  mkdirSync(dist)
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(archive, path)), { recursive: true })
    writeFileSync(join(archive, path), content)
  }
  // A released version, as dist.mjs reads it: its directory and index.html.
  for (const d of distDirs) {
    mkdirSync(join(dist, d), { recursive: true })
    writeFileSync(join(dist, d, "index.html"), "")
  }
  return { root, archive, dist }
}

const release = (slug, version, commit = COMMIT) => JSON.stringify({ slug, version, commit })

test("a declared, new version with its release.json, and a demo, pass", () => {
  const { root, archive, dist } = setup(
    { "map/1.2.0/index.html": "", "map/1.2.0/assets/index-Ab_c.js": "", "map/1.2.0/release.json": release("map", "1.2.0"), "map/demo/demo.grist": "", "map/demo/demo.json": "{}" },
    ["map/1.1.0"],
  )
  assert.deepEqual(checkRelease({ archive, dist, declared, commit: COMMIT }), { versions: ["map@1.2.0"], demos: ["map"], problems: [] })
  rmSync(root, { recursive: true })
})

test("a demo without its widget's release is refused", () => {
  const { root, archive, dist } = setup({ "map/1.2.0/index.html": "", "map/1.2.0/release.json": release("map", "1.2.0"), "kanban-board/demo/demo.grist": "", "kanban-board/demo/demo.json": "{}" })
  assert.match(checkRelease({ archive, dist, declared, commit: COMMIT }).problems.join("\n"), /kanban-board\/demo: kanban-board isn't released by this archive/)
  rmSync(root, { recursive: true })
})

test("a version the commit doesn't declare is refused", () => {
  const { root, archive, dist } = setup({ "kanban-board/1.99.0/index.html": "", "kanban-board/1.99.0/release.json": release("kanban-board", "1.99.0") })
  assert.match(checkRelease({ archive, dist, declared, commit: COMMIT }).problems.join("\n"), /declares kanban-board@0\.3\.1, not 1\.99\.0/)
  rmSync(root, { recursive: true })
})

test("a version released already, or a release.json from elsewhere, is refused", () => {
  const { root, archive, dist } = setup({ "map/1.2.0/index.html": "", "map/1.2.0/release.json": release("map", "1.2.0", "b".repeat(40)) }, ["map/1.2.0"])
  const problems = checkRelease({ archive, dist, declared, commit: COMMIT }).problems.join("\n")
  assert.match(problems, /released already/)
  assert.match(problems, /release\.json: names/)
  rmSync(root, { recursive: true })
})

test("routing files, dotfiles, symlinks, other paths and unknown demos are refused", () => {
  const { root, archive, dist } = setup({
    "map/1.2.0/release.json": release("map", "1.2.0"),
    "map/1.2.0/_redirects": "",
    "map/1.2.0/.env": "",
    "_worker.js": "",
    "nope/demo/demo.json": "{}",
    "map/README.md": "",
  })
  symlinkSync("/etc/passwd", join(archive, "map", "1.2.0", "link"))
  const problems = checkRelease({ archive, dist, declared, commit: COMMIT }).problems.join("\n")
  for (const re of [/_redirects: a routing file/, /\.env: a dotfile/, /_worker\.js: a routing file/, /nope is not a declared widget/, /map\/README\.md: neither/, /link: neither a file nor a directory/]) {
    assert.match(problems, re)
  }
  rmSync(root, { recursive: true })
})

test("a version is released when widgets-dist has its index.html, and needs one in the archive", () => {
  // A directory left without index.html is not a release: it is built again.
  const { root, archive, dist } = setup({ "map/1.2.0/index.html": "", "map/1.2.0/release.json": release("map", "1.2.0") })
  mkdirSync(join(dist, "map", "1.2.0"), { recursive: true })
  assert.deepEqual(checkRelease({ archive, dist, declared, commit: COMMIT }).problems, [])
  rmSync(join(archive, "map", "1.2.0", "index.html"))
  assert.match(checkRelease({ archive, dist, declared, commit: COMMIT }).problems.join("\n"), /map\/1\.2\.0: no index\.html/)
  rmSync(root, { recursive: true })
})

test("a version or a demo under a name that isn't a widget's slug is refused", () => {
  const odd = { ...declared, "foo--bar": "1.0.0" }
  const { root, archive, dist } = setup({ "foo--bar/1.0.0/index.html": "", "foo--bar/1.0.0/release.json": release("foo--bar", "1.0.0"), "foo--bar/demo/demo.grist": "", "foo--bar/demo/demo.json": "{}" })
  const { versions, problems } = checkRelease({ archive, dist, declared: odd, commit: COMMIT })
  assert.deepEqual(versions, [])
  assert.match(problems.join("\n"), /foo--bar\/1\.0\.0\/index\.html: not a widget's slug/)
  assert.match(problems.join("\n"), /foo--bar\/demo\/demo\.grist: not a widget's slug/)
  rmSync(root, { recursive: true })
})
