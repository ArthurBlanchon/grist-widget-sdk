#!/usr/bin/env node
// pnpm e2e:grist <widget dir>... : the catalog's check in a real Grist.
//
// It is `create-grist-widget check` (packages/create-grist-widget/src/check.mjs,
// ADR 0026 decision 1), run from the workspace: the catalog's CI runs the
// code every widget repository gets. Its options and output are that
// command's; screenshots default to ./e2e-grist-output here.

import { pathToFileURL } from "node:url"

import { runCheck } from "../../packages/create-grist-widget/src/check.mjs"

export * from "../../packages/create-grist-widget/src/check.mjs"

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const argv = process.argv.slice(2)
  // Throwaway branch: every kind of link, clicked in Firefox, before the usual check.
  if (argv.includes("firefox")) {
    const { spawnSync } = await import("node:child_process")
    spawnSync(process.execPath, ["scripts/links-probe/links-probe.mjs", "firefox", "before=scripts/links-probe/before.html", "after=widgets/record-editor/dist"], { stdio: "inherit" })
  }
  // Folders are required here: an empty list (a workflow's empty $DIRS) is a mistake, not the root.
  if (!argv.some((a, i) => !a.startsWith("--") && !["--out", "--baseline", "--browser", "--grist-url", "--timeout"].includes(argv[i - 1]))) {
    console.error("Usage: pnpm e2e:grist <widget dir>... (the options of create-grist-widget check)")
    process.exit(2)
  }
  if (!argv.includes("--out")) argv.push("--out", "e2e-grist-output")
  process.exit(await runCheck(argv, { usage: "Usage: pnpm e2e:grist <widget dir>... (the options of create-grist-widget check)" }))
}
