import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { test } from "node:test"

import { checkChangelog } from "./check-widgets.mjs"
import { UNRELEASED_PLACEHOLDER } from "./dist.mjs"
import { demoHash } from "./demos.mjs"
import { buildDifferences, DEMO_DIFFERENCE, summary, unreleasedChanges, withStaleDemos } from "./unreleased.mjs"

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

test("the placeholder line keeps a version from being released", () => {
  const { widgets } = catalog()
  write(join(widgets, "b", "CHANGELOG.md"), CHANGELOG.replace("## 0.2.0", `## 0.2.1 (2026-11-28)\n\n${UNRELEASED_PLACEHOLDER}\n\n## 0.2.0`))
  assert.match(checkChangelog(join(widgets, "b"), "0.2.1").join(), /placeholder line/)
})
