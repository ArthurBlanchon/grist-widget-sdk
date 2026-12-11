import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { test } from "node:test"

import { checkRelease, gitReader, RELEASE_TREE, treeProblems } from "./release-check.mjs"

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

/** A repository with main's history: `commit(files, message)` writes the files and commits on main. */
function repo() {
  const dir = mkdtempSync(join(tmpdir(), "release-tree-"))
  const git = (...args) => execFileSync("git", ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", ...args], { encoding: "utf8" }).trim()
  git("init", "-q", "-b", "main")
  const commit = (files, message) => {
    for (const [path, content] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true })
      writeFileSync(join(dir, path), content)
    }
    git("add", "-A")
    git("commit", "-q", "-m", message)
    return git("rev-parse", "HEAD")
  }
  return { dir, git, commit }
}
const manifest = (version, extra = {}) => JSON.stringify({ name: "map", version, ...extra })

test("a release is built from the commit that first declares it, or the same tree", () => {
  const { dir, git, commit } = repo()
  commit({ "widgets/map/package.json": manifest("1.1.0"), "widgets/map/src/a.ts": "1", "packages/core/x.ts": "1", "docs/a.md": "1" }, "start")
  const released = commit({ "widgets/map/package.json": manifest("1.2.0") }, "release map 1.2.0")
  const reader = gitReader(dir)
  assert.deepEqual(treeProblems(reader, released, "map", "1.2.0"), [])
  // A later push that changes nothing it is built from: the same tree.
  const docs = commit({ "docs/a.md": "2" }, "docs")
  assert.deepEqual(treeProblems(reader, docs, "map", "1.2.0"), [])
  // Its package.json touched without its version: still declared first by the release.
  const touched = commit({ "widgets/map/package.json": manifest("1.2.0", { description: "d" }) }, "describe")
  assert.match(treeProblems(reader, touched, "map", "1.2.0").join(), /first declared by [0-9a-f]{40}, and widgets\/map changed since/)
  // A change to the SDK after the release's merge: refused.
  const sdk = commit({ "packages/core/x.ts": "2" }, "sdk")
  const problems = treeProblems(reader, sdk, "map", "1.2.0").join()
  assert.match(problems, new RegExp(`first declared by ${released}`))
  assert.match(problems, /packages changed since/)
  assert.ok(RELEASE_TREE.includes("packages"))
  // A change to the workflow that builds it: refused too.
  const recipe = commit({ ".github/workflows/deploy-apps.yml": "node-version: 24" }, "recipe")
  assert.match(treeProblems(reader, recipe, "map", "1.2.0").join(), /\.github\/workflows\/deploy-apps\.yml changed since/)
  assert.match(treeProblems(reader, recipe, "map", "1.2.0").join(), /raise it again in a new release pull request/)
  // A version no commit declares.
  assert.match(treeProblems(reader, sdk, "map", "9.9.9").join(), /no commit on main's first-parent line declares it/)
  // checkRelease runs it for each version it accepts.
  const { root, archive, dist } = setup({ "map/1.2.0/index.html": "", "map/1.2.0/release.json": release("map", "1.2.0", sdk) })
  assert.match(checkRelease({ archive, dist, declared: { map: "1.2.0" }, commit: sdk, git: reader }).problems.join(), /packages changed since/)
  const ok = setup({ "map/1.2.0/index.html": "", "map/1.2.0/release.json": release("map", "1.2.0", released) })
  git("checkout", "-q", released)
  assert.deepEqual(checkRelease({ archive: ok.archive, dist: ok.dist, declared: { map: "1.2.0" }, commit: released, git: reader }).problems, [])
  for (const d of [dir, root, ok.root]) rmSync(d, { recursive: true })
})

test("a shallow checkout can't be checked, so it is refused", () => {
  const { dir, commit } = repo()
  commit({ "widgets/map/package.json": manifest("1.1.0") }, "start")
  const head = commit({ "widgets/map/package.json": manifest("1.2.0") }, "release")
  const shallow = mkdtempSync(join(tmpdir(), "release-shallow-"))
  execFileSync("git", ["clone", "-q", "--depth", "1", `file://${dir}`, shallow])
  const { root, archive, dist } = setup({ "map/1.2.0/index.html": "", "map/1.2.0/release.json": release("map", "1.2.0", head) })
  assert.match(checkRelease({ archive, dist, declared: { map: "1.2.0" }, commit: head, git: gitReader(shallow) }).problems.join(), /shallow/)
  for (const d of [dir, shallow, root]) rmSync(d, { recursive: true })
})

test("anything but a version's index.html and the types a build ships is refused: a page would carry no policy", () => {
  const { root, archive, dist } = setup({
    "map/1.2.0/index.html": "",
    "map/1.2.0/assets/icon.svg": "<svg/>",
    "map/1.2.0/assets/frame.html": "",
    "map/1.2.0/assets/route.gpx": "<gpx/>",
    "map/1.2.0/release.json": release("map", "1.2.0"),
  })
  const { problems } = checkRelease({ archive, dist, declared, commit: COMMIT })
  assert.deepEqual(problems.map((p) => p.split(":")[0]).sort(), ["map/1.2.0/assets/frame.html", "map/1.2.0/assets/icon.svg", "map/1.2.0/assets/route.gpx"])
  assert.match(problems[0], /no Content Security Policy/)
  rmSync(root, { recursive: true })
})
