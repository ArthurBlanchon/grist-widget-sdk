import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

import { checkChangelog } from "./check-widgets.mjs"
import { UNRELEASED_PLACEHOLDER } from "./dist.mjs"
import { buildDifferences, summary, unreleasedChanges } from "./unreleased.mjs"
import {
  bumpPatch,
  carriedRaises,
  changelogEntry,
  insertEntry,
  parseSlugs,
  placeholderEntry,
  setVersion,
  writeRaises,
} from "./unreleased-branch.mjs"

const HERE = dirname(fileURLToPath(import.meta.url))

function write(path, text) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text)
}

const CHANGELOG = "# Changelog\n\nWhat changed in each version, for the people using the widget. Newest first.\n\n## 0.2.0 (2026-11-20)\n\n- Something.\n"

/** A widgets/ folder and a widgets-dist checkout: `a` built as released, `b` changed, `c` raised, `d` unbuilt. */
function catalog() {
  const root = mkdtempSync(join(tmpdir(), "unreleased-"))
  const widgets = join(root, "widgets")
  const dist = join(root, "widgets-dist")
  for (const [slug, version] of [["a", "0.2.0"], ["b", "0.2.0"], ["c", "0.3.0"], ["d", "0.2.0"]]) {
    write(join(widgets, slug, "package.json"), `{\n  "name": "@grist-widgets/${slug}",\n  "version": "${version}"\n}\n`)
    write(join(widgets, slug, "CHANGELOG.md"), CHANGELOG)
    write(join(dist, slug, "0.2.0", "index.html"), "<html>same</html>")
    write(join(dist, slug, "0.2.0", "assets", "index.js"), "same")
    write(join(dist, slug, "0.2.0", "release.json"), "{}")
    write(join(dist, slug, "0.2.0", "CHANGELOG.md"), CHANGELOG)
  }
  write(join(widgets, "_shared", "package.json"), '{ "version": "0.0.0" }\n')
  for (const slug of ["a", "b", "c"]) {
    write(join(widgets, slug, "dist", "index.html"), "<html>same</html>")
    write(join(widgets, slug, "dist", "assets", "index.js"), slug === "b" ? "changed" : "same")
  }
  return { widgets, dist }
}

test("a build compares equal to its release, apart from the files the release adds", () => {
  const { widgets, dist } = catalog()
  assert.deepEqual(buildDifferences(join(widgets, "a", "dist"), join(dist, "a", "0.2.0")), [])
  assert.deepEqual(buildDifferences(join(widgets, "b", "dist"), join(dist, "b", "0.2.0")), ["assets/index.js"])
  write(join(widgets, "a", "dist", "assets", "extra.js"), "")
  assert.deepEqual(buildDifferences(join(widgets, "a", "dist"), join(dist, "a", "0.2.0")), ["assets/extra.js"])
})

test("unreleased changes: a changed build at a released version, not a raised version or an unbuilt widget", () => {
  const { widgets, dist } = catalog()
  const changes = unreleasedChanges({ widgetsDir: widgets, distDir: dist })
  assert.deepEqual(changes.map((c) => c.slug), ["b"])
  assert.deepEqual(unreleasedChanges({ widgetsDir: widgets, distDir: dist, only: ["a"] }), [])
  assert.match(summary(changes), /\*\*b\*\*: differs from its release 0\.2\.0 \(`assets\/index\.js`\)/)
  assert.match(summary([]), /Every widget built here matches its release/)
})

test("slugs are checked against the pattern and the folders of widgets/", () => {
  const { widgets } = catalog()
  assert.deepEqual(parseSlugs(" b  a b\n", widgets), ["a", "b"])
  assert.deepEqual(parseSlugs("", widgets), [])
  for (const bad of ["../a", "-a", "A", "a;rm", "_shared", "missing", "a/b"]) {
    assert.throws(() => parseSlugs(bad, widgets), /not a catalog widget/, bad)
  }
})

test("a version is raised in exactly one place", () => {
  assert.equal(bumpPatch("0.2.9"), "0.2.10")
  assert.throws(() => bumpPatch("0.2"))
  assert.equal(setVersion('{ "version": "0.2.0" }', "0.2.0", "0.2.1"), '{ "version": "0.2.1" }')
  assert.throws(() => setVersion('{ "version": "0.2.0", "x": { "version": "0.2.0" } }', "0.2.0", "0.2.1"))
  assert.throws(() => setVersion('{ "version": "0.1.0" }', "0.2.0", "0.2.1"))
})

test("changelog entries are read and inserted newest first", () => {
  const text = `${CHANGELOG}\n## 0.1.0 (2026-11-01)\n\n- First.\n`
  assert.equal(changelogEntry(text, "0.2.0"), "## 0.2.0 (2026-11-20)\n\n- Something.\n")
  assert.equal(changelogEntry(text, "0.3.0"), null)
  const added = insertEntry(text, placeholderEntry("0.2.1", "2026-11-28"))
  assert.equal(changelogEntry(added, "0.2.1"), `## 0.2.1 (2026-11-28)\n\n${UNRELEASED_PLACEHOLDER}\n`)
  assert.ok(added.indexOf("## 0.2.1") < added.indexOf("## 0.2.0"))
  assert.ok(added.startsWith("# Changelog\n\nWhat changed"))
})

test("the placeholder line keeps a version from being released", () => {
  const { widgets } = catalog()
  writeRaises({ widgetsDir: widgets, slugs: ["b"], carried: {}, date: "2026-11-28" })
  assert.match(checkChangelog(join(widgets, "b"), "0.2.1").join(), /placeholder line/)
})

test("the writer raises new widgets a patch and keeps what the branch has", () => {
  const { widgets } = catalog()
  // On the branch: `a` raised to a minor, with a line an agent wrote; `b` at main's version.
  const branch = {
    "widgets/a/package.json": '{ "version": "0.3.0" }',
    "widgets/a/CHANGELOG.md": `# Changelog\n\n## 0.3.0 (2026-11-27)\n\n- Written by hand.\n\n${CHANGELOG.slice(CHANGELOG.indexOf("## 0.2.0"))}`,
    "widgets/b/package.json": '{ "version": "0.2.0" }',
    "widgets/c/package.json": '{ "version": "0.2.5" }',
  }
  const declared = { a: "0.2.0", b: "0.2.0", c: "0.3.0", d: "0.2.0" }
  const carried = carriedRaises(declared, (p) => branch[p] ?? null)
  // `c` is below main's version on the branch: main released past it, so it's dropped.
  assert.deepEqual(Object.keys(carried), ["a"])
  const raised = writeRaises({ widgetsDir: widgets, slugs: ["a", "b"], carried, date: "2026-11-28" })
  assert.deepEqual(raised, [{ slug: "a", version: "0.3.0" }, { slug: "b", version: "0.2.1" }])
  assert.match(readFileSync(join(widgets, "a", "CHANGELOG.md"), "utf8"), /## 0\.3\.0 \(2026-11-27\)\n\n- Written by hand\.\n\n## 0\.2\.0/)
  assert.match(readFileSync(join(widgets, "b", "package.json"), "utf8"), /"version": "0\.2\.1"/)
  assert.match(readFileSync(join(widgets, "d", "package.json"), "utf8"), /"version": "0\.2\.0"/)
})

test("the writer refuses a branch it can't read safely", () => {
  const declared = { a: "0.2.0" }
  assert.throws(() => carriedRaises(declared, (p) => (p.endsWith("package.json") ? "not json" : null)), /not JSON/)
  assert.throws(() => carriedRaises(declared, (p) => (p.endsWith("package.json") ? '{ "version": "1" }' : null)), /version/)
  assert.throws(() => carriedRaises(declared, (p) => (p.endsWith("package.json") ? '{ "version": "0.3.0" }' : "# Changelog\n")), /no 0\.3\.0 entry/)
  const long = `## 0.3.0 (x)\n\n- ${"a".repeat(5000)}\n`
  assert.throws(() => carriedRaises(declared, (p) => (p.endsWith("package.json") ? '{ "version": "0.3.0" }' : long)), /over 4000/)
})

test("the writer imports nothing but Node's built-ins and dist.mjs, which imports only built-ins", () => {
  for (const [file, allowed] of [["unreleased-branch.mjs", ["./dist.mjs"]], ["dist.mjs", []]]) {
    const imports = [...readFileSync(join(HERE, file), "utf8").matchAll(/^\s*import\s[^"']*["']([^"']+)["']/gm)].map((m) => m[1])
    for (const spec of imports) assert.ok(spec.startsWith("node:") || allowed.includes(spec), `${file} imports ${spec}`)
  }
})
