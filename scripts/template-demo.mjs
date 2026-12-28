// The template's demo page (templates/grist-widget-template-vite/public/demo/):
// its document, generated from the template's widget declaration and its demo
// data, and the page that opens it in Grist running in the browser.
//
//   node scripts/template-demo.mjs build   regenerate it (needs Docker)
//   node scripts/template-demo.mjs page    rewrite only the page (no Docker)
//   node scripts/template-demo.mjs check   fail if it is missing or stale
//
// Every scaffold gets it, so a new widget opens in real Grist from the first
// `pnpm dev` (http://localhost:5173/demo/, the dev server's widget, edits
// reloading in place) with no Docker. public/ is the widget's own: `upgrade`
// never touches it, and `pnpm demo --save` regenerates it once the widget's
// tables change. scripts/template-demo.json records a hash of what the
// document was generated from, so `check` (CI) knows when that changed and
// the document must be regenerated.

import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import { writeInto } from "./widgets/registry.mjs"

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..")
const TEMPLATE = join(repoRoot, "templates/grist-widget-template-vite")
const DEMO_DIR = join(TEMPLATE, "public/demo")
const RECORD = join(repoRoot, "scripts/template-demo.json")

const cli = (file) => import(join(repoRoot, "packages/create-grist-widget/src", file))

/** What the document is generated from: the declaration's access, columns and title, and the demo's tables. */
export function demoHash({ options, metadata, demo }) {
  const source = { requiredAccess: options.requiredAccess ?? null, columns: options.columns ?? [], title: metadata?.title ?? null, demo }
  return createHash("sha256").update(JSON.stringify(source)).digest("hex").slice(0, 16)
}

async function declaration() {
  const { readWidgetExports } = await cli("grist-local.mjs")
  writeInto(TEMPLATE)
  return readWidgetExports(TEMPLATE, { demo: true })
}

async function build() {
  const { createDemoDocument, withLocalGrist } = await cli("demo.mjs")
  const found = await declaration()
  const bytes = await withLocalGrist(
    (grist) => createDemoDocument({ ...grist, options: found.options, name: found.metadata?.title ?? "Grist Widget Template", demo: found.demo }),
    { gristPort: 8694, container: "grist-widget-template-demo" }
  )
  mkdirSync(DEMO_DIR, { recursive: true })
  writeFileSync(join(DEMO_DIR, "demo.grist"), bytes)
  writeFileSync(join(DEMO_DIR, "index.html"), await pageHtml(found))
  writeFileSync(RECORD, `${JSON.stringify({ hash: demoHash(found) }, null, 2)}\n`)
  console.log(`template-demo: wrote ${DEMO_DIR} (${bytes.length} bytes)`)
}

/** The page for the template's title, as create-grist-widget generates it. */
async function pageHtml(found) {
  const { demoPageHtml } = await cli("demo-page.mjs")
  return demoPageHtml({ title: found.metadata?.title ?? "Grist Widget Template" })
}

async function page() {
  writeFileSync(join(DEMO_DIR, "index.html"), await pageHtml(await declaration()))
  console.log(`template-demo: wrote ${join(DEMO_DIR, "index.html")}`)
}

async function check() {
  const problems = []
  for (const file of ["demo.grist", "index.html"]) if (!existsSync(join(DEMO_DIR, file))) problems.push(`public/demo/${file} is missing`)
  const found = await declaration()
  const html = join(DEMO_DIR, "index.html")
  if (existsSync(html) && readFileSync(html, "utf8") !== (await pageHtml(found)))
    problems.push("public/demo/index.html isn't the page create-grist-widget generates (run `node scripts/template-demo.mjs page`)")
  // A scaffold renames the widget: its demo's section takes the new title only from the placeholder (create-grist-widget 0.8).
  const { DEMO_TITLE_PLACEHOLDER } = await cli("demo-page.mjs")
  const doc = join(DEMO_DIR, "demo.grist")
  if (existsSync(doc) && !readFileSync(doc).includes(Buffer.from(DEMO_TITLE_PLACEHOLDER)))
    problems.push("public/demo/demo.grist names its section with a fixed title, not the placeholder the page replaces")
  const recorded = existsSync(RECORD) ? JSON.parse(readFileSync(RECORD, "utf8")).hash : null
  if (recorded !== demoHash(found)) problems.push("the template's declaration (access, columns or title) or its demo data changed since the document was generated")
  if (problems.length) {
    console.error(`template-demo: ${problems.join("; ")}.`)
    console.error("Run `node scripts/template-demo.mjs build` (needs Docker) and commit the template's public/demo/ and scripts/template-demo.json.")
    process.exit(1)
  }
  console.log("template-demo: the template's demo document is current")
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const cmd = process.argv[2]
  if (cmd === "build") await build()
  else if (cmd === "page") await page()
  else if (cmd === "check") await check()
  else {
    console.error("Usage: node scripts/template-demo.mjs build|page|check")
    process.exit(2)
  }
  process.exit(0)
}
