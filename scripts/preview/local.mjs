#!/usr/bin/env node
// pnpm preview:local <widget> [--port 4173]
//
// A catalog widget in grist-static on this machine, while you edit it: the
// widget's Vite dev server (hot reload) and, beside it, its demo page with
// its last release's demo document. For fast UI work, and for screenshots
// (`pnpm preview:shots`); a release is still proven in a real Grist
// (`pnpm e2e:grist`, ADR 0002).

import { parseArgs } from "node:util"

import { gristStaticPackage } from "../site/grist-static.mjs"
import { demoDocument, demoPage, serveStatic, viteFor, widgetDir } from "./preview.mjs"

const { values, positionals } = parseArgs({ allowPositionals: true, options: { port: { type: "string", default: "4173" } } })
const slug = positionals[0]
const dir = widgetDir(slug)
const port = Number(values.port)

const { bytes, title } = demoDocument(slug)
const gristStatic = `${await gristStaticPackage()}/dist`

const { createServer } = await viteFor(dir)
const vite = await createServer({ root: dir, configFile: `${dir}/vite.config.ts`, server: { port: port + 1, strictPort: true, host: "127.0.0.1" } })
await vite.listen()
const widget = `http://127.0.0.1:${port + 1}/`

await serveStatic(port, {
  "/demo.grist": () => ({ type: "application/octet-stream", body: bytes }),
  "/gs/": gristStatic,
  "/": (path) => (path === "/" ? { type: "text/html; charset=utf-8", body: demoPage({ title, widget, gristStatic: "/gs/" }) } : null),
})

console.log(`${slug} in grist-static:  http://127.0.0.1:${port}/`)
console.log(`its Vite dev server:   ${widget}  (edits reload in place)`)
console.log("Ctrl-C stops both.")
