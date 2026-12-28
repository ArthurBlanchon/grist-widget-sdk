#!/usr/bin/env node
// pnpm preview <widget> [--target <name>] [the target's options]
//
// A catalog widget's preview while its look is worked on: the widget in its
// demo document, in grist-static, rebuilt from its source. The core
// (preview.mjs) makes it a folder of static files; a target
// (targets/<name>.mjs) shows it somewhere. README.md lists the targets and
// how to add one. A preview, not a proof: a release is still checked in a
// real Grist (`pnpm e2e:grist`, ADR 0002).

import { execFileSync } from "node:child_process"
import { existsSync } from "node:fs"
import { fileURLToPath } from "node:url"

const args = process.argv.slice(2)
const at = args.indexOf("--target")
const target = at < 0 ? "local" : args[at + 1]
if (at >= 0) args.splice(at, 2)

const file = new URL(`./targets/${target}.mjs`, import.meta.url)
if (!/^[a-z0-9-]+$/.test(target ?? "") || !existsSync(file)) {
  console.error(`pnpm preview: no target "${target ?? ""}" in scripts/preview/targets/`)
  process.exit(2)
}
// A widget is built on the SDK's build, which a new checkout doesn't have.
if (!existsSync(new URL("../../packages/core/dist", import.meta.url))) {
  execFileSync("pnpm", ["--filter", "grist-widget-sdk", "build"], { cwd: fileURLToPath(new URL("../..", import.meta.url)), stdio: "inherit" })
}
const { run } = await import(file.href)
await run(args)
