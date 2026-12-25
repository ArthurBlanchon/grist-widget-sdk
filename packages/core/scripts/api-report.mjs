#!/usr/bin/env node
// The SDK's API report: one api/<entry>.api.md per public entry point, made
// by API Extractor from the built declarations (dist/, `pnpm build` first).
// The reports are committed, so a change to a public name or type shows in
// review as a change to these files.
//
//   pnpm api:report          rewrite the reports from dist/
//   pnpm api:report --check  fail if dist/ no longer matches them (CI)
//
// It also writes api/reference.json, the docs' reference: each entry point's
// names with their kind and TSDoc summary (api-reference.mjs).

import { Extractor, ExtractorConfig } from "@microsoft/api-extractor"
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { referenceOf, reexportsOf } from "./api-reference.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const check = process.argv.includes("--check")

/** Entry point (package.json export) → its declaration file and report name. */
export const ENTRIES = [
  { entry: ".", dts: "dist/index.d.ts", report: "index" },
  { entry: "./app", dts: "dist/app.d.ts", report: "app" },
  { entry: "./actions", dts: "dist/actions.d.ts", report: "actions" },
  { entry: "./kit", dts: "dist/kit.d.ts", report: "kit" },
  { entry: "./kit/settings", dts: "dist/kit/settings.d.ts", report: "kit-settings" },
  { entry: "./emulator", dts: "dist/emulator.d.ts", report: "emulator" },
  { entry: "./emulator/testing", dts: "dist/emulator/testing.d.ts", report: "emulator-testing" },
]

const reportFolder = path.join(root, "api")
const tempFolder = path.join(root, "node_modules", ".api-report")
mkdirSync(reportFolder, { recursive: true })
mkdirSync(tempFolder, { recursive: true })

/**
 * shadcn's components, one entry each (tsup.kit.config.ts lists them): one
 * report for all, and shadcn's own docs for reference. Read from a copy whose
 * unions are sorted: TypeScript orders those it infers by what else it compiled.
 */
const uiFolder = path.join(reportFolder, "kit-ui")
mkdirSync(uiFolder, { recursive: true })
const ui = readdirSync(path.join(root, "dist/kit/ui")).filter((name) => name.endsWith(".d.ts"))
for (const name of ui) {
  const types = readFileSync(path.join(root, "dist/kit/ui", name), "utf8")
  writeFileSync(path.join(uiFolder, name), types.replace(/"[^"\n]*"(?: \| "[^"\n]*")+/g, (union) => union.split(" | ").sort().join(" | ")))
}
writeFileSync(path.join(uiFolder, "index.d.ts"), ui.map((name) => `export * from "./${name.slice(0, -5)}"\n`).join(""))

let failed = false
for (const { entry, dts, report } of [...ENTRIES, { entry: "./kit/ui/*", dts: "api/kit-ui/index.d.ts", report: "kit-ui" }]) {
  const mainEntryPointFilePath = path.join(root, dts)
  if (!existsSync(mainEntryPointFilePath)) {
    console.error(`${dts} is missing: run \`pnpm build\` first.`)
    process.exit(1)
  }
  const config = ExtractorConfig.prepare({
    configObject: {
      projectFolder: root,
      mainEntryPointFilePath,
      // The built declarations only: tsconfig.json includes src/, whose .ts
      // files API Extractor refuses to analyse.
      compiler: {
        overrideTsconfig: {
          compilerOptions: {
            target: "ES2020",
            lib: ["ES2020", "ES2022.Error", "DOM", "DOM.Iterable"],
            module: "ESNext",
            moduleResolution: "bundler",
            jsx: "react-jsx",
            strict: true,
            skipLibCheck: true,
          },
          include: ["dist/**/*.d.ts"],
        },
      },
      apiReport: {
        enabled: true,
        reportFileName: `${report}.api.md`,
        reportFolder,
        reportTempFolder: tempFolder,
      },
      docModel: { enabled: true, apiJsonFilePath: path.join(tempFolder, `${report}.api.json`) },
      dtsRollup: { enabled: false },
      tsdocMetadata: { enabled: false },
      messages: {
        // Report content only: missing release tags, forgotten exports and
        // TSDoc style are not this check's business.
        extractorMessageReporting: {
          default: { logLevel: "none" },
          "ae-wrong-input-file-type": { logLevel: "error" },
        },
        tsdocMessageReporting: { default: { logLevel: "none" } },
        compilerMessageReporting: { default: { logLevel: "warning" } },
      },
    },
    configObjectFullPath: path.join(root, "api", `${report}.api-extractor.json`),
    packageJsonFullPath: path.join(root, "package.json"),
  })
  const result = Extractor.invoke(config, {
    localBuild: !check,
    showVerboseMessages: false,
    // Recharts' types reach a package that ships a .ts file; ours, from src/, are still refused.
    messageCallback: (message) => {
      if (message.messageId === "ae-wrong-input-file-type" && message.sourceFilePath?.includes("/node_modules/")) message.logLevel = "none"
    },
  })
  if (!result.succeeded || (check && result.apiReportChanged)) {
    failed = true
    console.error(
      `::error::The API of grist-widget-sdk${entry === "." ? "" : entry.slice(1)} changed (api/${report}.api.md). ` +
        "Run `pnpm --filter grist-widget-sdk build && pnpm --filter grist-widget-sdk api:report` and commit the report: " +
        "the diff is the API change reviewers see."
    )
  } else {
    console.log(`api/${report}.api.md ${result.apiReportChanged ? "updated" : "unchanged"}`)
  }
}
rmSync(uiFolder, { recursive: true })
// The docs' reference, from the doc models just written (and the reports,
// for re-exports). Not after a failed entry: its doc model may be stale.
if (failed) process.exit(1)
const reference = {}
for (const { entry, report } of ENTRIES) {
  const name = entry === "." ? "grist-widget-sdk" : `grist-widget-sdk${entry.slice(1)}`
  const own = referenceOf(JSON.parse(readFileSync(path.join(tempFolder, `${report}.api.json`), "utf8")))
  const reexported = reexportsOf(readFileSync(path.join(reportFolder, `${report}.api.md`), "utf8"))
  reference[name] = [...own, ...reexported].sort((a, b) => a.name.localeCompare(b.name))
}
const referenceFile = path.join(reportFolder, "reference.json")
const next = `${JSON.stringify(reference, null, 2)}\n`
const current = existsSync(referenceFile) ? readFileSync(referenceFile, "utf8") : ""
if (next === current) console.log("api/reference.json unchanged")
else if (check) {
  failed = true
  console.error("::error::The SDK's reference changed (api/reference.json): run `pnpm --filter grist-widget-sdk api:report` and commit it.")
} else {
  writeFileSync(referenceFile, next)
  console.log("api/reference.json updated")
}

process.exit(failed ? 1 : 0)
