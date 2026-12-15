// pnpm preview <widget> [--port 4173]
//
// The preview served on this machine, grist-static included (no network
// needed once installed): rebuilt on each save, and the open widget reloads
// itself. `pnpm preview:shots` takes its screenshots.

import { parseArgs } from "node:util"

import { gristStaticPackage } from "../../site/grist-static.mjs"
import { previewSite, serveStatic } from "../preview.mjs"

export async function run(argv) {
  const { values, positionals } = parseArgs({ args: argv, allowPositionals: true, options: { port: { type: "string", default: "4173" } } })
  const port = Number(values.port)
  const gristStatic = `${await gristStaticPackage()}/dist`
  const { out } = await previewSite(positionals[0], { gristStatic: "/gs/", watch: true })
  await serveStatic(port, { "/gs/": gristStatic, "/": out })
  console.log(`${positionals[0]}: http://127.0.0.1:${port}/  (rebuilt on each save; Ctrl-C stops)`)
}
