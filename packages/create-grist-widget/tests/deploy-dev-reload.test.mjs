import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import vm from "node:vm"
import { describe, expect, it } from "vitest"

import { DEV_RELOAD_FILE, injectSelfReload, placeTarget, selfReloadScript } from "../src/deploy.mjs"

const PAGE = `<!doctype html><html><head><meta charset="UTF-8" /></head><body><div id="root"></div><script type="module" src="/w/dev/assets/index.js"></script></body></html>`

/** Runs the reload script as a page built at `current` would, with `published` in version.json; returns where it sent the page, or null. */
async function run(current, published) {
  let replaced = null
  const context = {
    document: { currentScript: current === null ? null : { dataset: { sha: current } } },
    location: { href: "https://owner.github.io/w/dev/?access=full", replace: (url) => (replaced = url) },
    fetch: async () => ({ ok: true, json: async () => ({ sha: published }) }),
    setInterval: () => 0,
    URL,
    Date,
  }
  vm.runInNewContext(selfReloadScript(), context)
  await new Promise((r) => setTimeout(r, 0))
  return replaced
}

describe("the dev channel's reload", () => {
  it("is a script file next to the page, never inline: a page's Content Security Policy refuses an inline script", () => {
    const site = mkdtempSync(path.join(tmpdir(), "dev-reload-"))
    const dist = path.join(site, "dist")
    mkdirSync(dist)
    writeFileSync(path.join(dist, "index.html"), PAGE)
    for (const sha of ["abc1234", "def5678"]) placeTarget({ siteDir: site, channel: "dev", distDir: dist, sha, ref: "refs/heads/dev" })
    const html = readFileSync(path.join(site, "dev", "index.html"), "utf8")
    // The page's two scripts: its own module, and the reload file for the newest build. None inline.
    expect(html.split("<script")).toHaveLength(3)
    expect(html).toContain(`<script type="module" src="/w/dev/assets/index.js"></script>`)
    expect(html).toContain(`<script src="${DEV_RELOAD_FILE}" data-sha="def5678"></script>`)
    // Once, and with the marker the smokes and the canary look for in the page.
    expect(html.split("grist-widget-sdk dev channel")).toHaveLength(2)
    expect(readFileSync(path.join(site, "dev", DEV_RELOAD_FILE), "utf8")).toBe(selfReloadScript())
    expect(JSON.parse(readFileSync(path.join(site, "dev", "version.json"), "utf8")).sha).toBe("def5678")
  })

  it("replaces the inline script an earlier deploy wrote", () => {
    const old = PAGE.replace("</body>", `<script>\n/* grist-widget-sdk dev channel: auto-reload when a newer build is published. */\n(function () {})();\n</script>\n</body>`)
    expect(injectSelfReload(old, "abc1234")).toBe(injectSelfReload(PAGE, "abc1234"))
  })

  it("sends the page to the newer build, keeping Grist's query, and stays put on its own", async () => {
    expect(await run("abc1234", "def5678")).toBe("https://owner.github.io/w/dev/?access=full&__dev=def5678")
    expect(await run("abc1234", "abc1234")).toBeNull()
    expect(await run(null, "def5678")).toBeNull()
  })
})
