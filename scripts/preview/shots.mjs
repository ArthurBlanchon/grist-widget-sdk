#!/usr/bin/env node
// pnpm preview:shots [url] [--out dir]
//
// Screenshots of a widget's demo page (by default `pnpm preview`'s,
// http://127.0.0.1:4173/): light and dark, on a laptop and a phone, once
// the widget has drawn inside Grist. For looking at a UI change while it is
// made; the real-Grist check's screenshots remain the proof.

import { mkdirSync } from "node:fs"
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

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
try {
  for (const scheme of ["light", "dark"]) {
    for (const size of SIZES) {
      const page = await browser.newPage({ viewport: { width: size.width, height: size.height }, colorScheme: scheme })
      const errors = []
      page.on("pageerror", (e) => errors.push(e.message))
      await page.goto(url)
      await widgetDrawn(page)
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
