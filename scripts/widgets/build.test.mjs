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
  const theme = (rule) => write("widgets/_shared/theme.css", rule)
  theme(".a { color: red }")
  write("widgets/_shared/ui.js", `document.title += "ui"`)
  for (const slug of ["a", "b", "c", "d"]) {
    raise(slug, "0.1.0")
    write(`widgets/${slug}/index.html`, PAGE)
    write(`widgets/${slug}/SPEC.md`, `---\nslug: ${slug}\naccess: full\n${{ a: "saved: on a click\ncsp: img-src https:\n", d: "saved: by itself\n" }[slug] ?? ""}---\n`)
    // The last one only imports what the others share: Vite writes no script for it, and its page starts that one.
    const shared = `import "../../_shared/theme.css"\nimport "../../_shared/ui.js"\n`
    const own = { a: `import { say as own } from "only-a"\nown("")\n`, b: `import { say as own } from "only-b"\nimport "./main.css"\nown("")\n` }[slug] ?? ""
    write(`widgets/${slug}/src/main.js`, shared + (slug === "d" ? `import "react"` : `import { say } from "react"\n${own}say(__WIDGET_SLUG__ + __WIDGET_VERSION__ + __WIDGET_ACCESS__ + __WIDGET_SAVED__)`))
  }
  write("widgets/b/public/world.json", "{}")
  // A package known by one file alone, too big to be written in the style sheet.
  write("node_modules/only-font/package.json", JSON.stringify({ name: "only-font", version: "1.0.0", license: "OFL-1.1" }))
  write("node_modules/only-font/x.woff2", "x".repeat(5000))
  write("widgets/b/src/main.css", `@font-face { font-family: x; src: url("only-font/x.woff2") }`)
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
  assert.doesNotMatch(read("a/v0/THIRD-PARTY-NOTICES.txt"), /only-b|only-font/)
  assert.match(read("b/v0/THIRD-PARTY-NOTICES.txt"), /only-font@1\.0\.0/)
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
  raise("b", "1.0.0")
  await buildWidgets({ widgetsDir: join(root, "widgets"), outDir: out })
  assert.deepEqual(readdirSync(join(out, "a")), files)
  assert.match(read("a/v0/index.html"), /data-version="0\.2\.0"/)
  assert.equal(JSON.parse(read("a/v0/saved.json")).version, "0.2.0")
  // Its address stays, whatever its number.
  assert.match(read("b/v0/index.html"), /data-version="1\.0\.0"/)

  // A class added to one widget changes the style sheet of all, and not the name of the scripts they share.
  theme(".a { color: blue }")
  const later = join(root, "later")
  await buildWidgets({ widgetsDir: join(root, "widgets"), outDir: later })
  const ours = (names) => names.filter((name) => /^(kit|libs)-/.test(name))
  assert.equal(ours(files).length, 2)
  assert.deepEqual(ours(readdirSync(join(later, "a"))), ours(files))

  // A document has nowhere to fetch what public/ holds from.
  write("widgets/a/public/world.json", "{}")
  await assert.rejects(buildWidgets({ widgetsDir: join(root, "widgets"), outDir: later }), /widgets\/a\/SPEC\.md: saved: .* public\//)
})
