import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { existsSync } from "node:fs"
import { test } from "node:test"
import { runInNewContext } from "node:vm"

import { oldAddressPage, REDIRECTS, RETIRED_WIDGETS, redirectFiles, redirectPage, redirectTarget, retiredWidgetPage } from "./redirects.mjs"

test("each old path gets an index.html that sends to its target", () => {
  const files = redirectFiles("")
  assert.equal(files.length, Object.keys(REDIRECTS).length + Object.keys(RETIRED_WIDGETS).length)
  const [path, html] = files.find(([p]) => p === "docs/contributing/deploy/index.html")
  assert.equal(path, "docs/contributing/deploy/index.html")
  assert.match(html, /http-equiv="refresh" content="0; url=https:\/\/github\.com\/.*site-deploy\.md"/)
  assert.match(html, /<meta name="robots" content="noindex">/)
})

test("a target inside the site takes the origin's base, a URL doesn't", () => {
  assert.equal(redirectTarget("/docs/sdk/", "/grist-widget-sdk/"), "/grist-widget-sdk/docs/sdk/")
  assert.equal(redirectTarget("/docs/sdk/", ""), "/docs/sdk/")
  assert.equal(redirectTarget("https://example.com/a", "/grist-widget-sdk/"), "https://example.com/a")
})

test("a target is escaped in the page", () => {
  assert.doesNotMatch(redirectPage('/a"><script>'), /"><script>/)
})

test("a target inside the docs is a real page", () => {
  const docs = new URL("../../apps/www/content/docs/", import.meta.url)
  for (const target of Object.values(REDIRECTS)) {
    if (!target.startsWith("/docs/")) continue
    const path = target.slice("/docs/".length).replace(/\/$/, "")
    const page = path === "" ? "index.mdx" : `${path}.mdx`
    const index = `${path}/index.mdx`
    assert.ok(existsSync(new URL(page, docs)) || existsSync(new URL(index, docs)), target)
  }
})

test("a retired widget's page shows in Grist's frame and links out, with no refresh", () => {
  const [, html] = redirectFiles("/grist-widget-sdk/").find(([p]) => p === "examples/hello-world/latest/index.html")
  assert.doesNotMatch(html, /http-equiv="refresh"/)
  assert.match(html, /<a href="\/grist-widget-sdk\/widgets\/" target="_blank" rel="noopener noreferrer">/)
  assert.doesNotMatch(retiredWidgetPage('/a"><script>'), /"><script>/)
  assert.ok(!Object.keys(REDIRECTS).some((from) => from in RETIRED_WIDGETS), "one page per path")
})

test("a target inside the site's own routes is a real route", () => {
  const app = new URL("../../apps/www/app/", import.meta.url)
  for (const target of [...Object.values(REDIRECTS), ...Object.values(RETIRED_WIDGETS)]) {
    if (!target.startsWith("/") || target.startsWith("/docs/")) continue
    assert.ok(existsSync(new URL(`${target.slice(1)}page.tsx`, app)), target)
  }
})

test("an address a widget had before sends the frame to the one it has, with what Grist wrote in the address", () => {
  const page = oldAddressPage()
  const script = page.split("<script>")[1].split("</script>")[0]
  const sentTo = []
  let watching
  class ResizeObserver {
    constructor(sized) {
      this.sized = sized
    }
    observe(element) {
      watching = { element, width: (width) => this.sized([{ contentRect: { width } }], this) }
    }
    disconnect() {
      watching = null
    }
  }
  const document = { documentElement: {} }
  runInNewContext(script, { document, ResizeObserver, location: { search: "?access=full&readonly=true", hash: "#a", replace: (url) => sentTo.push(url) } })
  // Not before: Chromium could leave the widget blank for good.
  assert.equal(watching?.element, document.documentElement)
  watching.width(0)
  assert.deepEqual(sentTo, [], "it waits until the frame has a size")
  watching.width(800)
  assert.deepEqual(sentTo, ["../v0/?access=full&readonly=true#a"])
  assert.equal(watching, null, "it goes once")
  // Its policy lets that script run, and nothing else.
  assert.ok(page.includes(`default-src 'none'; script-src 'sha256-${createHash("sha256").update(script).digest("base64")}'`))
})
