import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

import { checkChangelog } from "./check-widgets.mjs"
import { UNRELEASED_PLACEHOLDER } from "./dist.mjs"
import { demoHash } from "./demos.mjs"
import { buildDifferences, DEMO_DIFFERENCE, summary, unreleasedChanges, withStaleDemos } from "./unreleased.mjs"
import {
  branchLosses,
  bumpPatch,
  carriedRaises,
  changelogEntry,
  insertEntry,
  parseSlugs,
  placeholderEntry,
  setVersion,
  SITE_MANIFEST,
  siteRaise,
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

test("a widget whose served demo another release would make again is an unreleased change", async () => {
  const { widgets, dist } = catalog()
  const declared = (slug, demo = { rows: [{ Title: slug }] }) => ({ slug, title: slug, options: { columns: [{ name: "Title" }] }, demo })
  for (const slug of ["a", "b", "c", "d"]) {
    write(join(dist, slug, "demo", "demo.grist"), "")
    write(join(dist, slug, "demo", "demo.json"), JSON.stringify({ hash: demoHash(declared(slug)), title: slug }))
  }
  // a's demo data changed, b's build and demo data, c is raised, d's demo is as stored.
  const read = async (slug) => declared(slug, ["a", "b", "c"].includes(slug) ? { rows: [{ Title: "changed" }] } : undefined)
  const changes = await withStaleDemos(unreleasedChanges({ widgetsDir: widgets, distDir: dist }), { widgetsDir: widgets, distDir: dist, read })
  assert.deepEqual(changes, [
    { slug: "a", version: "0.2.0", differences: [DEMO_DIFFERENCE] },
    { slug: "b", version: "0.2.0", differences: ["assets/index.js", DEMO_DIFFERENCE] },
  ])
  assert.deepEqual(await withStaleDemos([], { widgetsDir: widgets, distDir: dist, only: ["d"], read }), [])
  // One that doesn't load is listed, and the others still are.
  const broken = async (slug) => {
    if (slug === "d") throw new Error("demo.ts: SyntaxError\n  at line 3")
    return read(slug)
  }
  const listed = await withStaleDemos([], { widgetsDir: widgets, distDir: dist, read: broken })
  assert.deepEqual(listed.map((c) => [c.slug, c.differences]), [["a", [DEMO_DIFFERENCE]], ["b", [DEMO_DIFFERENCE]], ["d", ["demo unreadable: demo.ts: SyntaxError"]]])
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

test("a `## ` in a code block or a comment is no entry, as check-widgets reads it", () => {
  const text = "# Changelog\n\n<!--\n## 9.9.9 (a note)\n-->\n\n```\n## 8.8.8\n```\n\n## 0.2.0 (2026-11-20)\n\n- Something.\n"
  assert.equal(changelogEntry(text, "9.9.9"), null)
  assert.equal(changelogEntry(text, "0.2.0"), "## 0.2.0 (2026-11-20)\n\n- Something.\n")
  const added = insertEntry(text, "## 0.2.1 (x)\n\n- New.\n")
  assert.ok(added.indexOf("## 0.2.1") > added.indexOf("-->"), "not inside the comment")
  assert.ok(added.indexOf("## 0.2.1") < added.indexOf("## 0.2.0"))
})

test("only a raise's version and its entry survive the daily run; anything else stops it", () => {
  const basePkg = '{\n  "name": "@grist-widgets/a",\n  "version": "0.2.0"\n}\n'
  const entry = "## 0.3.0 (2026-11-27)\n\n- Written by hand.\n"
  const base = { "widgets/a/package.json": basePkg, "widgets/a/CHANGELOG.md": CHANGELOG, ".github/x.yml": "a" }
  const good = {
    "widgets/a/package.json": basePkg.replace("0.2.0", "0.3.0"),
    "widgets/a/CHANGELOG.md": insertEntry(CHANGELOG, entry),
    ".github/x.yml": "a",
  }
  const carried = { a: { version: "0.3.0", entry } }
  const losses = (branch, changed) =>
    branchLosses({ changed, readBase: (p) => base[p] ?? null, readBranch: (p) => branch[p] ?? null, carried })
  assert.deepEqual(losses(good, ["widgets/a/package.json", "widgets/a/CHANGELOG.md"]), [])
  assert.match(losses({ ...good, ".github/x.yml": "b" }, [".github/x.yml"]).join(), /not a widget's version or changelog/)
  assert.match(losses({ ...good, "widgets/a/package.json": good["widgets/a/package.json"].replace('"name"', '"private": true, "name"') }, ["widgets/a/package.json"]).join(), /a field other than version/)
  const olderEdited = good["widgets/a/CHANGELOG.md"].replace("- Something.", "- Something else.")
  assert.match(losses({ ...good, "widgets/a/CHANGELOG.md": olderEdited }, ["widgets/a/CHANGELOG.md"]).join(), /beyond the 0\.3\.0 entry/)
  assert.match(losses({ ...good, "widgets/a/src/x.ts": "x" }, ["widgets/a/src/x.ts"]).join(), /not a widget's version/)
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
  assert.deepEqual(raised, [{ slug: "a", version: "0.3.0", carried: true }, { slug: "b", version: "0.2.1", carried: false }])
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
    const code = readFileSync(join(HERE, file), "utf8")
    // Static imports and re-exports (`... from "x"`, `import "x"`), dynamic imports, require.
    const specs = [
      ...code.matchAll(/\bfrom\s*["']([^"']+)["']/g),
      ...code.matchAll(/^\s*import\s*["']([^"']+)["']/gm),
      ...code.matchAll(/\bimport\s*\(\s*["']([^"']*)["']/g),
      ...code.matchAll(/\brequire\s*\(\s*["']([^"']*)["']/g),
    ].map((m) => m[1])
    for (const spec of specs) assert.ok(spec.startsWith("node:") || allowed.includes(spec), `${file} imports ${spec}`)
    assert.doesNotMatch(code, /\bimport\s*\(\s*[^"'\s]/, `${file}: an import() of a computed name`)
    assert.doesNotMatch(code, /\bcreateRequire\b|\brequire\s*\(\s*[^"'\s]/, `${file}: createRequire, or a require of a computed name`)
  }
})

test("the site's version is raised with the widgets', keeping the branch's when above main's", () => {
  const site = (v) => `{\n  "name": "www",\n  "version": "${v}",\n  "private": true\n}\n`
  assert.deepEqual(siteRaise(site("0.0.10"), null), { from: "0.0.10", version: "0.0.11", carried: false })
  // An agent chose a minor on the branch: kept.
  assert.deepEqual(siteRaise(site("0.0.10"), site("0.1.0")), { from: "0.0.10", version: "0.1.0", carried: true })
  // A publication merged since: main is past the branch's, raised again from main.
  assert.deepEqual(siteRaise(site("0.0.12"), site("0.0.11")), { from: "0.0.12", version: "0.0.13", carried: false })
  assert.throws(() => siteRaise(site("next"), null), /apps\/www\/package\.json: version/)
  assert.throws(() => siteRaise(site("0.0.10"), "nope"), /on the branch: not JSON/)
  // On the branch, only the site's version may change.
  const losses = (branch) =>
    branchLosses({ changed: [SITE_MANIFEST], readBase: () => site("0.0.10"), readBranch: () => branch, carried: {} })
  assert.deepEqual(losses(site("0.0.11")), [])
  assert.match(losses(site("0.0.11").replace('"private": true', '"private": false')).join(), /a field other than version/)
  assert.match(losses(null).join(), /not JSON, added or removed/)
})
