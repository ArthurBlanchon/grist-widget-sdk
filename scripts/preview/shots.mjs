#!/usr/bin/env node
// pnpm preview:shots [url] [--out dir]
//
// Screenshots of a widget's demo page (by default `pnpm preview`'s,
// http://127.0.0.1:4173/), or of a page of a Grist document: light and dark,
// on a laptop and a phone, once the widget has drawn inside Grist. For looking at a UI change while it is
// made; the real-Grist check's screenshots remain the proof.

import { mkdirSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { parseArgs } from "node:util"

import { chromium } from "playwright"

import { widgetDrawn } from "./preview.mjs"

const { values, positionals } = parseArgs({ allowPositionals: true, options: { out: { type: "string", default: ".preview/shots" } } })
const url = positionals[0] ?? "http://127.0.0.1:4173/"
const out = resolve(values.out)
mkdirSync(out, { recursive: true })

const SIZES = [
  { name: "laptop", width: 1280, height: 800 },
  { name: "phone", width: 390, height: 844 },
]

const { CHROMIUM_PATH, HTTPS_PROXY } = process.env
const browser = await chromium.launch({
  ...(CHROMIUM_PATH ? { executablePath: CHROMIUM_PATH } : {}),
  // Which may also add the key to a hosted Grist's document.
  ...(HTTPS_PROXY && !["127.0.0.1", "localhost"].includes(new URL(url).hostname) ? { proxy: { server: HTTPS_PROXY.replace(/\/$/, "") } } : {}),
})
try {
  // All at once: four pages take the time of one.
  await Promise.all(["light", "dark"].flatMap((scheme) => SIZES.map(async (size) => {
    const page = await browser.newPage({ viewport: { width: size.width, height: size.height }, colorScheme: scheme })
    const errors = []
    page.on("pageerror", (e) => errors.push(e.message))
    await page.goto(url)
    await widgetDrawn(page)
    // The first text isn't the last: taken once nothing has moved for a second, within 15.
    // Three while the page has Grist's "Still working" notice: it goes in two, or a hosted Grist keeps it, unseen.
    let image
    for (let same = 0, still = 2, left = 30; same < still && left > 0; left--) {
      await page.waitForTimeout(500)
      const next = await page.screenshot()
      same = image?.equals(next) ? same + 1 : 0
      still = (await page.getByText("Still working").count()) ? 6 : 2
      image = next
    }
    const file = join(out, `${scheme}-${size.name}.png`)
    writeFileSync(file, image)
    console.log(file + (errors.length ? `  (page errors: ${errors.join(" | ").slice(0, 300)})` : ""))
  })))
} finally {
  await browser.close()
}
