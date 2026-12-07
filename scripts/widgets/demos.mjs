#!/usr/bin/env node
// node scripts/widgets/demos.mjs <widgets-dist checkout> --released "<release.mjs's output>"
//
// The demo document of each widget named, <checkout>/<slug>/demo/demo.grist:
// the widget in a real Grist, on its demo data (src/app/demo.ts), or a table
// built from its declared columns and sample rows without one, as
// `create-grist-widget demo --save` makes for a widget
// repository. It is generated in a Grist started in Docker, so the release
// job makes it (Cloudflare's build has no Docker), for the widgets that
// run releases only (a demo travels with its widget's release, never alone),
// and again only when the widget's title, access, columns, demo data or the
// demo format changed (demo.json keeps a hash of them). The site serves it at
// /widgets/<slug>/demo/ (scripts/build-site.mjs). Prints the slugs it
// (re)generated.

import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"

import { DEMO_URL_PLACEHOLDER } from "../../packages/create-grist-widget/src/demo-page.mjs"
import { DEMO_FORMAT } from "../../packages/create-grist-widget/src/grist-local.mjs"
import { listWidgets, WIDGETS_DIR } from "./check-widgets.mjs"
import { SEMVER, SLUG } from "./dist.mjs"

// A demo is made again only at its widget's release: a change to
// DEMO_URL_PLACEHOLDER, or to how demo-page.mjs patches a document, breaks
// the demo page of every widget not released since, so it ships with every
// widget released (docs/operations/site-deploy.md); demos.test.mjs pins it.
/** What a demo document is generated from: the declaration's title, access and columns, and its demo data. */
export function demoHash({ title, options, demo = null }) {
  // The demo data and its format: a change to either regenerates the document.
  const input = { title, requiredAccess: options.requiredAccess ?? "read table", columns: options.columns ?? [], placeholder: DEMO_URL_PLACEHOLDER, ...(demo ? { demo, format: DEMO_FORMAT } : {}) }
  return createHash("sha256").update(JSON.stringify(input)).digest("hex").slice(0, 16)
}

/** The slugs of the `<slug>@<x.y.z>` lines in release.mjs's output; any other line is ignored. */
export const releasedSlugs = (output) =>
  [
    ...new Set(
      String(output)
        .split("\n")
        .map((line) => {
          // The patterns dist.mjs holds a version and a slug to: a release
          // they allow is never silently left without its demo.
          const [slug, version, extra] = line.trim().split("@")
          return extra === undefined && SLUG.test(slug ?? "") && SEMVER.test(version ?? "") ? slug : null
        })
        .filter(Boolean),
    ),
  ]

/** The demo.json a checkout has for `slug`, or null. */
export function storedDemo(distDir, slug) {
  const file = join(distDir, slug, "demo", "demo.json")
  return existsSync(file) && existsSync(join(distDir, slug, "demo", "demo.grist")) ? JSON.parse(readFileSync(file, "utf8")) : null
}

/** What a widget's demo document is generated from, read from its source. */
export async function declaredDemo(slug, widgetsDir = WIDGETS_DIR) {
  const { readWidgetExports } = await import("../../packages/create-grist-widget/src/grist-local.mjs")
  const { options, metadata, demo } = await readWidgetExports(join(widgetsDir, slug), { demo: true })
  return { slug, title: metadata?.title || options.title || slug, options, demo }
}

/** The widgets whose demo is missing or was generated from another declaration. */
export const demosToMake = (declared, distDir) =>
  declared.filter((w) => storedDemo(distDir, w.slug)?.hash !== demoHash(w))

async function main() {
  const distDir = process.argv[2] && resolve(process.argv[2])
  if (!distDir || process.argv[3] !== "--released" || process.argv.length !== 5) {
    console.error('Usage: node scripts/widgets/demos.mjs <widgets-dist checkout> --released "<release.mjs\'s output>"')
    process.exit(2)
  }
  const slugs = releasedSlugs(process.argv[4])
  const unknown = slugs.filter((s) => !listWidgets().includes(s))
  if (unknown.length) {
    console.error(`Not catalog widgets: ${unknown.join(", ")}`)
    process.exit(2)
  }
  const declared = []
  for (const slug of slugs) declared.push(await declaredDemo(slug))
  const todo = demosToMake(declared, distDir)
  if (todo.length === 0) return
  const { createDemoDocument, withLocalGrist } = await import("../../packages/create-grist-widget/src/demo.mjs")
  await withLocalGrist(
    async (grist) => {
      for (const w of todo) {
        const dir = join(distDir, w.slug, "demo")
        mkdirSync(dir, { recursive: true })
        writeFileSync(join(dir, "demo.grist"), await createDemoDocument({ ...grist, options: w.options, name: w.title, demo: w.demo }))
        writeFileSync(join(dir, "demo.json"), `${JSON.stringify({ hash: demoHash(w), title: w.title }, null, 2)}\n`)
        console.log(w.slug)
      }
    },
    { gristPort: 8694, container: "grist-widget-catalog-demos", log: (m) => console.error(m) },
  )
}

if (import.meta.url === `file://${process.argv[1]}`) await main()
