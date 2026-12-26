import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { test } from "node:test"

import { BASE, parseCspExtra, specCsp, widgetCsp } from "../../packages/create-grist-widget/src/csp.mjs"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { gunzipSync } from "node:zlib"

import { savedPage } from "../../packages/create-grist-widget/src/saved.mjs"
import { checkPluginApi, checkShippedPluginApi, PLUGIN_API_DIR, PLUGIN_API_FILE, PLUGIN_API_GRIST_STATIC, pinnedPluginApi, shippedPluginApi } from "../../packages/create-grist-widget/src/plugin-api.mjs"
import { GRIST_STATIC_INTEGRITY, gristStaticPackage } from "../site/grist-static.mjs"
import { listWidgets, parseFrontMatter, WIDGETS_DIR } from "./check-widgets.mjs"

const directives = (policy) => Object.fromEntries(policy.split("; ").map((d) => [d.split(" ")[0], d.split(" ").slice(1)]))

test("the base runs only the widget's own scripts", () => {
  const p = directives(widgetCsp())
  // No outside script, Grist's plugin API included: the build ships its own copy (create-grist-widget's src/plugin-api.mjs).
  assert.deepEqual(p["script-src"], ["'self'"])
  assert.deepEqual(p["object-src"], ["'none'"])
  assert.deepEqual(p["connect-src"], ["'self'"])
  assert.ok(!widgetCsp().includes("unsafe-eval"))
})

test("a spec adds sources; grist is any http(s) origin; object-src replaces 'none'", () => {
  const { extra, problems } = parseCspExtra("connect-src grist https://*.basemaps.cartocdn.com; object-src blob:")
  assert.deepEqual(problems, [])
  const p = directives(widgetCsp(extra))
  assert.deepEqual(p["connect-src"], ["'self'", "https:", "http:", "https://*.basemaps.cartocdn.com"])
  assert.deepEqual(p["object-src"], ["blob:"])
  assert.deepEqual(directives(widgetCsp())["connect-src"], BASE["connect-src"])
})

test("scripts, eval and other schemes can't be added", () => {
  for (const bad of ["script-src https://x.example", "default-src *", "connect-src 'unsafe-eval'", "connect-src javascript:", "img-src *", "connect-src http://x.example", "img-src", "connect-src https:", "connect-src http:"]) {
    assert.ok(parseCspExtra(bad).problems.length > 0, bad)
  }
})

test("every catalog widget's csp front matter parses", async () => {
  const { readFileSync } = await import("node:fs")
  const { join } = await import("node:path")
  for (const slug of listWidgets()) {
    const { data } = parseFrontMatter(readFileSync(join(WIDGETS_DIR, slug, "SPEC.md"), "utf8"))
    assert.deepEqual(parseCspExtra(data.csp).problems, [], slug)
  }
})

test("connect-src takes named hosts or grist, never a bare scheme; other directives may", () => {
  assert.match(parseCspExtra("connect-src https:").problems[0], /send data anywhere/)
  assert.deepEqual(parseCspExtra("img-src https:; style-src https:").problems, [])
})

test("the build and the check read csp: the same way", () => {
  assert.equal(specCsp("---\nslug: a\ncsp: connect-src grist\naccess: full\n---\n# A\n"), "connect-src grist")
  // An empty value is empty, not the next line's key.
  assert.equal(specCsp("---\ncsp:\naccess: full\n---\n"), "")
  assert.equal(specCsp("# no front matter"), "")
  assert.equal(specCsp('---\ncsp: "connect-src grist"\n---\n'), "connect-src grist")
  // A SPEC.md saved on Windows: a dropped declaration would build, and be refused at run time.
  assert.equal(specCsp("\uFEFF---\r\ncsp: connect-src https://api.example.com\r\n---\r\n# A\r\n"), "connect-src https://api.example.com")
})

test("in a document, a widget reaches its site and what its spec adds, and a build with a file to fetch is refused", () => {
  const files = {
    "index.html": `<meta content="${widgetCsp()}" /><script type="module" crossorigin src="./assets/index.js"></script><script src="./${PLUGIN_API_FILE}"></script>`,
    [PLUGIN_API_FILE]: "var grist",
    "assets/index.js": "1",
    "THIRD-PARTY-NOTICES.txt": "MIT",
  }
  const policy = (html) => directives(html.split('"')[1])
  const page = savedPage(files)
  assert.ok(!page.includes("'self'"))
  assert.deepEqual(policy(page)["connect-src"], ["https://site.invalid"])
  // The hash covers the build the script runs: the same script with another build is refused.
  assert.notDeepEqual(policy(savedPage({ ...files, "assets/index.js": "2" }))["script-src"], policy(page)["script-src"])
  const script = createHash("sha256").update(page.slice(page.indexOf(">", page.indexOf("<script")) + 1, page.lastIndexOf("</script>"))).digest("base64")
  assert.deepEqual(policy(page)["script-src"], [`'sha256-${script}'`, "blob:"])
  const { extra } = parseCspExtra("connect-src grist")
  const withGrist = { ...files, "index.html": files["index.html"].replace(widgetCsp(), widgetCsp(extra)) }
  assert.deepEqual(policy(savedPage(withGrist, extra))["connect-src"], ["https://site.invalid", "https:", "http:"])
  assert.throws(() => savedPage({ ...files, "assets/later.js": "2" }), /later\.js/)
})

test("in a document, a page of several scripts holds each one after those it imports, and loads none later", () => {
  const files = {
    "index.html": `<meta content="${widgetCsp()}" /><script type="module" crossorigin src="./assets/index.js"></script><link rel="modulepreload" crossorigin href="./assets/kit.js"><link rel="stylesheet" crossorigin href="./assets/kit.css"><link rel="stylesheet" crossorigin href="./assets/index.css"><script src="./${PLUGIN_API_FILE}"></script>`,
    [PLUGIN_API_FILE]: "var grist",
    "assets/index.js": `import{a}from"./kit.js";import"./lib.js";1`,
    "assets/kit.js": `import"./lib.js";export{a}`,
    "assets/lib.js": "2",
    "assets/kit.css": "b{}",
    "assets/index.css": "i{}",
    "THIRD-PARTY-NOTICES.txt": "MIT",
  }
  const held = (page) => JSON.parse(gunzipSync(Buffer.from(/atob\("([^"]+)"\)/.exec(page)[1], "base64")))
  const page = savedPage(files)
  assert.ok(!page.includes("<link"))
  const [, css, scripts] = held(page)
  assert.equal(css, "b{}\ni{}")
  // A number is the place of the script imported there: the page puts its address.
  assert.deepEqual(scripts, [["2"], [`import"`, 0, `";export{a}`], [`import{a}from"`, 1, `";import"`, 0, `";1`], [`import"`, 2, `";`]])
  // A script of the widget's that only imports: Vite leaves it out, and the page starts each one it named.
  const each = savedPage({ ...files, "index.html": files["index.html"].replace("<script", `<script type="module" crossorigin src="./assets/lib.js"></script><script`) })
  assert.ok(!each.includes("src="))
  assert.deepEqual(held(each)[2].at(-1), [`import"`, 0, `";import"`, 2, `";`])
  assert.throws(() => savedPage({ ...files, "assets/lib.js": `import"./index.js"` }), /import each other/)
  assert.throws(() => savedPage({ ...files, "assets/lib.js": `import("./later.js")`, "assets/later.js": "3" }), /later\.js/)
  // Held for another script, and asked for again later: its name leads nowhere from there.
  assert.throws(() => savedPage({ ...files, "assets/index.js": `import"./kit.js";import("./lib.js")` }), /index\.js loads assets\/lib\.js later/)
})

test("the shipped plugin API is pinned: the committed file matches its sha512", () => {
  assert.equal(PLUGIN_API_FILE, `grist-plugin-api-${PLUGIN_API_GRIST_STATIC}.js`)
  assert.equal(pinnedPluginApi().license, "Apache-2.0")
  assert.match(checkPluginApi(Buffer.from("grist = {}"))[0], /not the pinned file/)
})

test("a build ships the plugin API minified, with the copyright notices its libraries' licences ask to keep", async () => {
  const { bytes } = await shippedPluginApi()
  assert.ok(bytes.length < pinnedPluginApi().bytes.length / 4, `${bytes.length} bytes`)
  const code = bytes.toString("utf8")
  const copyrights = (text) => text.match(/Copyright (?:OpenJS|Jeremy|2012|Joyent).*/g)
  assert.deepEqual(copyrights(code), copyrights(pinnedPluginApi().bytes.toString("utf8")))
  assert.equal(code.match(/copyright/gi).length, pinnedPluginApi().bytes.toString("utf8").match(/copyright/gi).length)
  // The page's scripts read the global it declares.
  assert.match(code, /^var grist;/m)
  // The SDK recognises a formula error by its class's name (sdk/runtime/cells.ts).
  assert.match(code, /class RaisedException\b/)
  assert.deepEqual(await checkShippedPluginApi(bytes), [])
  assert.match((await checkShippedPluginApi(pinnedPluginApi().bytes))[0], /not the pinned file, minified/)
})

// The committed copy and licence are grist-static's, from its npm tarball
// (integrity-checked). Needs the registry: always run in CI, skipped offline elsewhere.
test("the committed plugin API and licence are grist-static's own", async (t) => {
  assert.ok(GRIST_STATIC_INTEGRITY[PLUGIN_API_GRIST_STATIC], `grist-static ${PLUGIN_API_GRIST_STATIC} has no pinned integrity`)
  let pkg
  try {
    pkg = await gristStaticPackage(PLUGIN_API_GRIST_STATIC)
  } catch (error) {
    if (process.env.CI || !/fetch failed|ENOTFOUND|EAI_AGAIN|answered/.test(String(error?.message ?? error))) throw error
    t.skip(`registry unreachable: ${error.message}`)
    return
  }
  assert.ok(readFileSync(join(pkg, "dist", "grist-plugin-api.js")).equals(readFileSync(join(PLUGIN_API_DIR, PLUGIN_API_FILE))))
  assert.equal(readFileSync(join(pkg, "LICENSE.txt"), "utf8"), readFileSync(join(PLUGIN_API_DIR, "LICENSE.txt"), "utf8"))
  assert.equal(JSON.parse(readFileSync(join(pkg, "package.json"), "utf8")).license, "Apache-2.0")
})
