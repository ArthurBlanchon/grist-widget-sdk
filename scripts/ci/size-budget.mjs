// The template's built JavaScript, gzipped, against a budget: every widget
// starts from the template, so this is the SDK's weight in every widget. It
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
 * 105 KB, about 5 % of headroom again. 112 KB while the SDK reads a cell in
 * two ways (ADR 0036: 103.2 KB before, 107.7 KB with both; 110.8 KB with
 * Grist's colours, 1.3 KB, and the write door of ADR 0037, 1.5 KB), then
 * 114 KB: links from a widget saved in the document, columns read again when
 * the pointer comes back and lists of references before Grist 1.7.12 brought
 * it to 112.0 KB. Lowered again in the pull request that removes the old one.
 */
export const SIZE_BUDGET_GZIP_BYTES = 114_000

/** Grist's plugin API as a build ships it, at the root of dist/ (create-grist-widget's src/plugin-api.mjs). */
const PLUGIN_API = /^grist-plugin-api-.*\.js$/

/** The gzipped size of every .js file under `dir`, but those at the paths in `skip` (relative to `dir`). */
export function jsGzipBytes(dir, skip = []) {
  let total = 0
  const walk = (d, rel) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name)
      const r = rel ? `${rel}/${e.name}` : e.name
      if (e.isDirectory()) walk(p, r)
      else if (e.name.endsWith(".js") && !skip.includes(r)) total += gzipSync(readFileSync(p), { level: 9 }).length
    }
  }
  walk(dir, "")
  return total
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2]
  if (!dir) {
    console.error("Usage: node scripts/ci/size-budget.mjs <dist dir>")
    process.exit(2)
  }
  // Grist's plugin API, which the build ships next to the page, is Grist's
  // code at a fixed size, not the widget's: out of its budget (ADR 0016).
  const size = jsGzipBytes(dir, readdirSync(dir).filter((f) => PLUGIN_API.test(f)))
  const kb = (n) => `${(n / 1000).toFixed(1)} KB`
  console.log(`size-budget: ${kb(size)} of JavaScript (gzip), budget ${kb(SIZE_BUDGET_GZIP_BYTES)}`)
  if (size > SIZE_BUDGET_GZIP_BYTES) {
    console.error(`size-budget: over by ${kb(size - SIZE_BUDGET_GZIP_BYTES)}. Find what grew, or raise SIZE_BUDGET_GZIP_BYTES in scripts/ci/size-budget.mjs and say why.`)
    process.exit(1)
  }
}
