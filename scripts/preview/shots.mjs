#!/usr/bin/env node
// pnpm preview:shots [url] [--out dir]
//
// Screenshots of a widget's demo page (by default `pnpm preview:local`'s,
// http://127.0.0.1:4173/): light and dark, on a laptop and a phone, once
// the widget has drawn inside Grist. For looking at a UI change while it is
// made; the real-Grist check's screenshots remain the proof.

import { mkdirSync } from "node:fs"
import { join, resolve } from "node:path"
import { parseArgs } from "node:util"

import { chromium } from "playwright"

const { values, positionals } = parseArgs({ allowPositionals: true, options: { out: { type: "string", default: ".preview/shots" } } })
const url = positionals[0] ?? "http://127.0.0.1:4173/"
const out = resolve(values.out)
mkdirSync(out, { recursive: true })

const SIZES = [
  { name: "laptop", width: 1280, height: 800 },
  { name: "phone", width: 390, height: 844 },
]

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
try {
  for (const scheme of ["light", "dark"]) {
    for (const size of SIZES) {
      const page = await browser.newPage({ viewport: { width: size.width, height: size.height }, colorScheme: scheme })
      const errors = []
      page.on("pageerror", (e) => errors.push(e.message))
      await page.goto(url)
      // Drawn: the widget's frame has text other than the SDK's
      // "Connecting to Grist" screen.
      const drawn = async () => {
        for (const frame of page.frames()) {
          if (frame === page.mainFrame() || !/^https?:/.test(frame.url())) continue
          const text = await frame.evaluate(() => document.body?.innerText ?? "").catch(() => "")
          if (text.trim() !== "" && !text.includes("Connecting to Grist")) return true
        }
        return false
      }
      const until = Date.now() + 60_000
      while (!(await drawn())) {
        if (Date.now() > until) throw new Error(`${url}: the widget didn't draw within 60 s`)
        await page.waitForTimeout(250)
      }
      await page.waitForTimeout(500)
      const file = join(out, `${scheme}-${size.name}.png`)
      await page.screenshot({ path: file })
      console.log(file + (errors.length ? `  (page errors: ${errors.join(" | ").slice(0, 300)})` : ""))
      await page.close()
    }
  }
} finally {
  await browser.close()
}
