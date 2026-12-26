import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { test } from "node:test"
import { gunzipSync } from "node:zlib"

import { buildWidgets } from "./build.mjs"

const PAGE = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
  </head>
  <body>
    <script src="https://docs.getgrist.com/grist-plugin-api.js"></script>
    <script type="module" src="/src/main.js"></script>
  </body>
</html>
`

test("the widgets share their files; what is a widget's own is on its page, so a new version renames none", async (t) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "build-widgets-")))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const write = (file, text) => {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    writeFileSync(join(root, file), text)
  }
  for (const name of ["react", "only-a", "only-b"]) {
    write(`node_modules/${name}/package.json`, JSON.stringify({ name, version: "1.0.0", license: "MIT", type: "module", main: "index.js" }))
    write(`node_modules/${name}/index.js`, `document.title += "${name}"\nexport const say = (text) => document.body.append("${name}", text)`)
  }
  const raise = (slug, version) => write(`widgets/${slug}/package.json`, JSON.stringify({ version }))
  for (const slug of ["a", "b", "c", "d"]) {
    raise(slug, "0.1.0")
    write(`widgets/${slug}/index.html`, PAGE)
    write(`widgets/${slug}/SPEC.md`, `---\nslug: ${slug}\naccess: full\n${{ a: "saved: on a click\ncsp: img-src https:\n", d: "saved: by itself\n" }[slug] ?? ""}---\n`)
    // The last one only imports what the others share: Vite writes no script for it, and its page starts that one.
    write(`widgets/${slug}/src/main.js`, slug === "d" ? `import "react"` : `import { say } from "react"\n${slug < "c" ? `import { say as own } from "only-${slug}"\nown("")\n` : ""}say(__WIDGET_SLUG__ + __WIDGET_VERSION__ + __WIDGET_ACCESS__ + __WIDGET_SAVED__)`)
  }
  write("widgets/b/public/world.json", "{}")
  const out = join(root, "out")
  const read = (file) => readFileSync(join(out, file), "utf8")
  const libs = (slug) => /\.\.\/\.\.\/a\/libs-[\w-]+\.js/.exec(read(`${slug}/v0/index.html`))[0]

  await buildWidgets({ widgetsDir: join(root, "widgets"), outDir: out })
  const files = readdirSync(join(out, "a"))
  assert.equal(libs("a"), libs("d"))
  assert.match(read("a/v0/index.html"), /<html data-widget="a" data-version="0\.1\.0" data-access="full" data-saves="on a click"/)
  // Each page's policy and notices are its own.
  assert.match(read("a/v0/index.html"), /img-src [^;]*https:/)
  assert.doesNotMatch(read("b/v0/index.html"), /img-src [^;]*https:/)
  assert.match(read("a/v0/THIRD-PARTY-NOTICES.txt"), /only-a@1\.0\.0/)
  assert.doesNotMatch(read("a/v0/THIRD-PARTY-NOTICES.txt"), /only-b/)
  // The page a document can hold is made of the files the address serves.
  const { version, html } = JSON.parse(read("a/v0/saved.json"))
  assert.equal(version, "0.1.0")
  assert.doesNotMatch(html, /\.\.\/a\//)
  const [, , scripts, notices] = JSON.parse(gunzipSync(Buffer.from(/atob\("([^"]+)"\)/.exec(html)[1], "base64")))
  assert.ok(scripts.some((parts) => parts.join("") === read(libs("a").replace("../../", ""))))
  assert.equal(notices, read("a/v0/THIRD-PARTY-NOTICES.txt"))
  assert.doesNotMatch(read("d/v0/saved.json"), /\.\.\/a\//)
  assert.deepEqual(readdirSync(join(out, "b/v0")).sort(), ["THIRD-PARTY-NOTICES.txt", "index.html", "licenses.json", "world.json"])

  raise("a", "0.2.0")
  await buildWidgets({ widgetsDir: join(root, "widgets"), outDir: out })
  assert.deepEqual(readdirSync(join(out, "a")), files)
  assert.match(read("a/v0/index.html"), /data-version="0\.2\.0"/)
  assert.equal(JSON.parse(read("a/v0/saved.json")).version, "0.2.0")
})
