// The template's built JavaScript, gzipped, against a budget: every widget
// starts from the template, so this is the least a new widget weighs: the
// SDK and the catalog's frame, form and settings. It
// fails when the build grows past the budget, so a dependency or a feature
// can't add weight unnoticed (zod once added 23 KB to every widget).
//
//   node scripts/ci/size-budget.mjs <dist dir>
//
// Raising the budget is a decision: change SIZE_BUDGET_GZIP_BYTES in this
// file in the pull request that needs it, and say why.

import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { gzipSync } from "node:zlib"

/**
 * Measured at 93.7 KB after SDK 0.4.0 (no zod), with a 100 KB budget. The
 * chrome's languages (ADR 0021) and the SDK since brought it to 100.0 KB,
 * and tailwind-merge 3.7.1 (a patch, 2026-11-29) to 100.4 KB: raised to
 * 105 KB, about 5 % of headroom again. 112 KB: one type for a cell and the
 * write door (ADRs 0036 and 0037), Grist's colours, links from a widget saved
 * in the document and lists of references before Grist 1.7.12 brought it to
 * 109.3 KB. 116 KB: the document's own theme (ADR 0008), its part of the
 * settings for 3 KB, brought it to 115.5 KB. Loaded only with the settings, that
 * part adds 1.6 KB in all, and is missing once the site has a newer version.
 * 172 KB: the template starts with the catalog's frame, its settings and its
 * form, which brought it to 168.0 KB. 175 KB: the header, the slide and a
 * person's own search and filters (several at once, references, a list to
 * search past eight values, 2.1 KB) brought it to 173.1 KB.
 * 177 KB: what a reference shows (its "References" setting) brought it to
 * 174.9 KB, and a list of references edited in the form (0.5 KB) to 175.4 KB.
 * Little headroom on purpose: the next weight is seen when it comes.
 */
export const SIZE_BUDGET_GZIP_BYTES = 177_000

/** Grist's plugin API as a build ships it (create-grist-widget's src/plugin-api.mjs): Grist's code at a fixed size, not the widget's. */
export const PLUGIN_API = /^grist-plugin-api-.*\.js$/

/** The gzipped size of every .js file under `dir`, but Grist's plugin API. */
export function jsGzipBytes(dir) {
  let total = 0
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name)
    if (e.isDirectory()) total += jsGzipBytes(p)
    else if (e.name.endsWith(".js") && !PLUGIN_API.test(e.name)) total += gzipSync(readFileSync(p), { level: 9 }).length
  }
  return total
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2]
  if (!dir) {
    console.error("Usage: node scripts/ci/size-budget.mjs <dist dir>")
    process.exit(2)
  }
  const size = jsGzipBytes(dir)
  const kb = (n) => `${(n / 1000).toFixed(1)} KB`
  console.log(`size-budget: ${kb(size)} of JavaScript (gzip), budget ${kb(SIZE_BUDGET_GZIP_BYTES)}`)
  if (size > SIZE_BUDGET_GZIP_BYTES) {
    console.error(`size-budget: over by ${kb(size - SIZE_BUDGET_GZIP_BYTES)}. Find what grew, or raise SIZE_BUDGET_GZIP_BYTES in scripts/ci/size-budget.mjs and say why.`)
    process.exit(1)
  }
}
