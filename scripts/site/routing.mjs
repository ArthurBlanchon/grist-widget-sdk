// The files a host reads as routing rather than serves as content: on
// Cloudflare Pages, `_headers`, `_redirects`, `_routes.json` and
// `_worker.js` (a file or a directory) at the output's root, and a
// `functions/` directory at the project's root. Whoever writes one decides
// what every path of the origin answers, the released widgets' included.
//
// They come from the site's own scripts only (ADR 0028, decision 2): this
// one writes `_headers` (scripts/site/headers.mjs), nothing writes the
// others. Any of them in what the docs, the widgets or the template built,
// or a `functions/` in the repository, fails the build
// (scripts/build-site.mjs). Node's built-ins only.

import { existsSync, readdirSync } from "node:fs"
import { join } from "node:path"

/** Names a host reads as routing wherever they are found in the output. */
export const ROUTING_NAMES = ["_headers", "_redirects", "_routes.json", "_worker.js"]

/** Every routing file or directory under `dir`, at any depth, as paths relative to it. */
export function routingFiles(dir) {
  const found = []
  const walk = (rel) => {
    for (const entry of readdirSync(join(dir, rel), { withFileTypes: true })) {
      const path = rel ? `${rel}/${entry.name}` : entry.name
      if (ROUTING_NAMES.includes(entry.name) || (!rel && entry.name === "functions")) found.push(path)
      else if (entry.isDirectory()) walk(path)
    }
  }
  if (existsSync(dir)) walk("")
  return found.sort()
}

/** A `functions/` directory at the project's root, which Cloudflare Pages compiles into the origin. */
export function projectFunctions(root) {
  return existsSync(join(root, "functions")) ? ["functions"] : []
}
