#!/usr/bin/env node
// Builds apps/www + the catalog widgets (their channels and demos) +
// grist-static + the template's own preview, and assembles them into ./site
// — the single deployable tree, shared by every host that serves this site.
//
// The site is published at TWO independent origins, deliberately: some
// enterprise networks allowlist github.io while blocking unknown domains,
// and some do the reverse. Neither origin redirects to the other, and each
// carries a complete copy (docs, catalog widgets and their demos), so the
// docs' links resolve within whichever origin the reader can reach.
//
//   GitHub Pages     SITE_BASE=/grist-widget-sdk/  -> arthurblanchon.github.io/grist-widget-sdk/
//   Cloudflare Pages (SITE_BASE unset)             -> gristwidgets.com
//
// Next bakes the base path into emitted hrefs AND into JS chunks, so the two
// origins genuinely need two build runs — one artifact cannot be correct at
// both a subpath and a domain root. Same source, same script, different env.
//
// SITE_BASE is the only base knob on purpose. It used to be two independent
// vars (WWW_BASE + a playground base) that had to agree; setting www's while
// serving from a domain root is what broke the first gristwidgets.com deploy
// (every asset 404'd, every link pointed off-domain). Deriving both from one
// value makes that class of mismatch unrepresentable.

import { execFileSync } from "node:child_process"
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { demoPageHtml, GRIST_STATIC_VERSION } from "../packages/create-grist-widget/src/demo-page.mjs"
import { copyGristStatic } from "./site/grist-static.mjs"
import { siteHeaders } from "./site/headers.mjs"
import { oldAddressPage, redirectFiles } from "./site/redirects.mjs"
import { projectFunctions, routingFiles } from "./site/routing.mjs"
import { devPointerPage, siteTarget } from "./site/targets.mjs"
import { assess, measure } from "./site/budget.mjs"
import { buildWidgets } from "./widgets/build.mjs"
import { writeSiteCatalog } from "./widgets/catalog.mjs"
import { changelogEntries } from "./widgets/check-widgets.mjs"
import { writeRegistry } from "./widgets/registry.mjs"
import { ADDRESS, declaredVersions, RELEASE_BRANCH, releasedWidgets } from "./widgets/dist.mjs"

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..")

/** Normalize to either "" (domain root) or "/prefix/" (subpath). */
function normalizeBase(raw) {
  const trimmed = (raw ?? "").trim()
  if (!trimmed || trimmed === "/") return ""
  return `/${trimmed.replace(/^\/+|\/+$/g, "")}/`
}

const siteBase = normalizeBase(process.env.SITE_BASE)
// siteBase is "" at a domain root (Next's basePath rejects a bare "/") --
// but gristStaticBase is consumed as a Vite `base` value and
// as a demo page's script URL, which need a real leading slash even at a
// domain root, or they resolve relative to the current page instead of the
// site root (found live on a Cloudflare Pages preview, PR #111).
const gristStaticBase = `${siteBase || "/"}grist-static/${GRIST_STATIC_VERSION}/`
// Deliberately not "/template/" -- that was the retired showcase path (see
// templates/grist-widget-template-vite/README.md's "Live preview" section)
// that used to cause hub/channel confusion in the template itself. A
// distinctly different name keeps this preview from being mistaken for a
// resurrection of that.
const templatePreviewBase = `${siteBase || "/"}template-preview/`

// Which copy search engines should index. Both origins emit the same canonical,
// so the site is browsable from either but indexed once.
const canonicalOrigin =
  process.env.WWW_CANONICAL_ORIGIN?.trim() || "https://gristwidgets.com"

// Where THIS build is served, base path included. OG images are made absolute
// against it so a page's link preview loads from the same origin serving the
// page — otherwise github.io previews would break whenever gristwidgets.com
// did, which defeats the point of two independent origins.
const siteOrigin = (
  process.env.SITE_ORIGIN?.trim() || canonicalOrigin
).replace(/\/$/, "")
const siteUrl = `${siteOrigin}${siteBase}`.replace(/\/$/, "")

const outDir = join(repoRoot, "site")

function run(args, env) {
  console.log(`\n$ pnpm ${args.join(" ")}`)
  execFileSync("pnpm", args, {
    cwd: repoRoot,
    stdio: "inherit",
    env: { ...process.env, ...env },
  })
}

// The catalog widgets (widgets/<slug>/), from the widgets-dist branch
// (scripts/widgets/dist.mjs, ADR 0038): each at its one address,
// /widgets/<slug>/v0/, the files they share in /widgets/a/, and a page at each
// address of before, /<version>/ and /latest/, that opens it. The source being
// built is at /widgets/<slug>/dev/: on main, what is merged and not
// released yet, to check in a real Grist before a release.
//
// SITE_TARGET says which: `production` (what a publication releases: only
// released versions, none built from source), or `dev` (main's own origin,
// and any other build when unset: a version not released yet served from
// its /dev/ build) (scripts/site/targets.mjs, ADR 0031).
const WIDGETS_DIST_REPO = process.env.WIDGETS_DIST_REPO?.trim() || "ArthurBlanchon/grist-widget-sdk"
const target = siteTarget(process.env)

/** A copy of the widgets-dist branch in `dest`, or null with WIDGETS_DIST=none. */
async function fetchReleasedWidgets(dest) {
  if (process.env.WIDGETS_DIST_DIR) return resolve(process.env.WIDGETS_DIST_DIR)
  if (process.env.WIDGETS_DIST === "none") return null
  const url = `https://codeload.github.com/${WIDGETS_DIST_REPO}/tar.gz/refs/heads/${RELEASE_BRANCH}`
  const res = await fetch(url, { cache: "no-store" })
  // No branch yet, or the wrong repository: the build would serve main under
  // released numbers.
  if (res.status === 404) throw new Error(`${url}: HTTP 404, no ${RELEASE_BRANCH} branch (WIDGETS_DIST=none builds without it)`)
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)
  mkdirSync(dest, { recursive: true })
  const archive = `${dest}.tgz`
  writeFileSync(archive, Buffer.from(await res.arrayBuffer()))
  execFileSync("tar", ["-xzf", archive, "--strip-components=1", "-C", dest])
  return dest
}

async function buildCatalogWidgets() {
  const scratch = mkdtempSync(join(tmpdir(), "grist-catalog-"))
  const out = join(scratch, "out")
  const widgetsDir = join(repoRoot, "widgets")
  const declared = declaredVersions(widgetsDir)
  const copy = (from, to) => cpSync(from, join(out, to), { recursive: true })
  const write = (path, text) => {
    mkdirSync(dirname(join(out, path)), { recursive: true })
    writeFileSync(join(out, path), text)
  }

  const distDir = await fetchReleasedWidgets(join(scratch, "dist"))
  const widgets = releasedWidgets(distDir)
  const missing = Object.keys(declared).filter((slug) => widgets[slug]?.version !== declared[slug])
  if (missing.length && target.failOnUnreleased) {
    throw new Error(
      `the tree declares widget versions ${RELEASE_BRANCH} doesn't have: ` +
        `${missing.map((slug) => `${slug}@${declared[slug]}`).join(", ")} (publish.yml builds them; a ${target.target} build never does)`,
    )
  }
  // Every shared file since the first publication: a page opened then may still load one.
  if (distDir && existsSync(join(distDir, "a"))) copy(join(distDir, "a"), "a")
  for (const [slug, { dir }] of Object.entries(widgets)) copy(join(distDir, dir), `${slug}/${ADDRESS}`)

  // /dev/: every widget built from the source this build has. A version that
  // isn't released yet (a pull request's preview, a local run, dev) is that
  // build. Production builds nothing from source: /dev/ says where dev is.
  if (target.buildSource) {
    const source = join(scratch, "source")
    await buildWidgets({ outDir: source })
    copy(join(source, "a"), "a")
    for (const slug of Object.keys(declared)) copy(join(source, slug, ADDRESS), `${slug}/dev`)
    for (const slug of target.serveUnreleased ? missing : []) {
      console.log(`${slug}@${declared[slug]} is not released yet: this build serves its source build`)
      rmSync(join(out, slug, ADDRESS), { recursive: true, force: true })
      copy(join(source, slug, ADDRESS), `${slug}/${ADDRESS}`)
      widgets[slug] = { version: declared[slug] }
    }
  } else for (const slug of Object.keys(declared)) write(`${slug}/dev/index.html`, devPointerPage(target.devUrl, slug))

  for (const [slug, widget] of Object.entries(widgets)) {
    const recorded = join(out, slug, ADDRESS, "release.json")
    const { released = new Date().toISOString(), columns } = existsSync(recorded) ? JSON.parse(readFileSync(recorded, "utf8")) : {}
    // Grist's widget list gives the columns its release recorded: none for a widget built here from source.
    widget.columns = columns
    // What a widget reads, saved in a document or opened outside Grist, to know the newest version.
    write(`${slug}/versions.json`, `${JSON.stringify([{ version: widget.version, publishedAt: released, path: `${ADDRESS}/` }], null, 2)}\n`)
    // Its changelog names every version it had. One that left the repository
    // has none: writeSiteCatalog refuses it.
    const changelog = join(widgetsDir, slug, "CHANGELOG.md")
    const versions = existsSync(changelog) ? changelogEntries(readFileSync(changelog, "utf8")).map(([version]) => version) : []
    for (const old of ["latest", ...versions]) write(`${slug}/${old}/index.html`, oldAddressPage())
    // Its demo page: the demo document the publication made
    // (scripts/widgets/demos.mjs), in grist-static.
    const demo = distDir && join(distDir, slug, "demo")
    if (!demo || !existsSync(join(demo, "demo.grist")) || !existsSync(join(demo, "demo.json"))) continue
    const { title } = JSON.parse(readFileSync(join(demo, "demo.json"), "utf8"))
    copy(join(demo, "demo.grist"), `${slug}/demo/demo.grist`)
    write(`${slug}/demo/index.html`, demoPageHtml({ title, widget: `../${ADDRESS}/`, gristStatic: gristStaticBase }))
  }
  return { out, widgets }
}

/**
 * Builds the template's own pristine source (unmodified, no example
 * overlay) and returns the built dir. No scratch project or separate
 * `pnpm install` is needed -- templates/* is already a
 * real pnpm workspace member (pnpm-workspace.yaml), already resolving
 * grist-widget-sdk from packages/core/dist the same way www does.
 *
 * Must go through `pnpm --filter grist-widget-template-vite exec ...` run
 * from repoRoot -- same as run()'s own pattern -- rather than `cd`ing into
 * the template directory and running a bare `pnpm exec` there. The template
 * carries its own nested pnpm-workspace.yaml (needed so it also works as a
 * standalone project once scaffolded externally); pnpm resolves the
 * workspace root by walking up from cwd to the *nearest*
 * pnpm-workspace.yaml, so a bare `pnpm exec` cwd'd inside the template
 * stops at that nested file instead of continuing up to the monorepo's real
 * root -- pnpm then treats the template as a one-package workspace of its
 * own, where its "grist-widget-sdk": "workspace:^" dependency can't
 * resolve. Reproduced live on Cloudflare Pages' fresh-clone build for this
 * PR (ERR_PNPM_WORKSPACE_PKG_NOT_FOUND) though not locally, where an
 * already-consistent node_modules from a prior root install papered over
 * it. `--filter` from repoRoot never has this ambiguity.
 *
 * This can only ever demonstrate the release page, the non-embedded/non-DEV
 * state -- the local-dev page only shows when main.tsx passes
 * `dev: import.meta.env.DEV` (see templates/grist-widget-template-vite/src/main.tsx),
 * which is false in every production build, this one included.
 * Seeing the local-dev page stays a `pnpm dev` (local-only) thing by design;
 * what this proves is that the release page renders correctly, and it lets a
 * reviewer paste the preview URL into a real Grist doc to see the actual
 * starter widget embedded.
 */
function buildTemplatePreview() {
  const scratchDir = mkdtempSync(join(tmpdir(), "grist-widget-template-preview-"))
  const outDir = join(scratchDir, "out")

  execFileSync(
    "pnpm",
    [
      "--filter", "grist-widget-template-vite",
      "exec", "vite", "build",
      "--base", templatePreviewBase,
      "--outDir", outDir,
    ],
    { cwd: repoRoot, stdio: "inherit" }
  )

  return outDir
}

// Routing files come from this script only (scripts/site/routing.mjs, ADR
// 0028): a `functions/` in the repository would be compiled into the origin
// by Cloudflare Pages, whatever this build does.
if (projectFunctions(repoRoot).length) {
  console.error("::error::the repository has a functions/ directory, which Cloudflare Pages would serve. Refusing to build.")
  process.exit(1)
}

console.log(
  `Building site\n  target           ${target.target}\n  SITE_BASE        ${siteBase || "(domain root)"}\n` +
    `  grist-static base     ${gristStaticBase}\n` +
    `  template preview base ${templatePreviewBase}\n` +
    `  served at             ${siteUrl}\n` +
    `  canonical origin      ${canonicalOrigin}`
)

// grist-widget-sdk: the catalog widgets and the template preview build on it.
run(["--filter", "grist-widget-sdk", "build"])

run(["--filter", "www", "build"], {
  // Empty means "no basePath" to next.config.mjs — which is exactly right at
  // a domain root. Passing "" rather than deleting the key keeps the intent
  // explicit in the build log.
  WWW_BASE: siteBase,
  WWW_SITE_URL: siteUrl,
  WWW_CANONICAL_ORIGIN: canonicalOrigin,
})

console.log("\nCatalog widgets")
const { out: catalogOut, widgets: catalogWidgets } = await buildCatalogWidgets()

console.log("\nBuilding template preview")
const templatePreviewOut = buildTemplatePreview()

console.log("\nAssembling ./site")
rmSync(outDir, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })
console.log(`\nCopying grist-static ${GRIST_STATIC_VERSION}`)
await copyGristStatic(join(outDir, "grist-static", GRIST_STATIC_VERSION))
cpSync(templatePreviewOut, join(outDir, "template-preview"), { recursive: true })
rmSync(dirname(templatePreviewOut), { recursive: true, force: true })

// www publishes at the site root, including its own /docs/*. Guard against its
// build ever emitting a top-level entry that would silently shadow
// grist-static/ or template-preview/.
for (const entry of readdirSync(join(repoRoot, "apps/www/out"))) {
  if (entry === "grist-static" || entry === "template-preview") {
    console.error(
      `::error::apps/www build produced a top-level '${entry}', which collides with ${entry}/. Refusing to publish.`
    )
    process.exit(1)
  }
  cpSync(join(repoRoot, "apps/www/out", entry), join(outDir, entry), {
    recursive: true,
  })
}

// Next's /widgets/ was copied just above, with a page per catalog widget at
// /widgets/<slug>/ (its index.html): each widget's addresses and demo go next to
// that page, and what they share in /widgets/a/. Nothing of Next's may be
// overwritten.
for (const slug of readdirSync(catalogOut)) {
  for (const entry of readdirSync(join(catalogOut, slug))) {
    if (existsSync(join(outDir, "widgets", slug, entry))) {
      console.error(`::error::widgets/${slug}/${entry} collides with a page of apps/www. Refusing to publish.`)
      process.exit(1)
    }
  }
  cpSync(join(catalogOut, slug), join(outDir, "widgets", slug), { recursive: true })
}
rmSync(dirname(catalogOut), { recursive: true, force: true })
// The catalog's lists, from the specs (scripts/widgets/catalog.mjs): for
// agents, and for Grist's widget gallery (GRIST_WIDGET_LIST_URL), with this
// origin's install URLs (ADR 0038).
for (const file of ["catalog.json", "grist-widgets.json"]) {
  if (existsSync(join(outDir, "widgets", file))) {
    console.error(`::error::widgets/${file} collides with a page of apps/www. Refusing to publish.`)
    process.exit(1)
  }
}
writeSiteCatalog(join(outDir, "widgets"), siteUrl, { released: catalogWidgets })

// The catalog's component library as a shadcn registry item, from
// widgets/_shared/ at this commit (scripts/widgets/registry.mjs):
// `shadcn add <origin>/r/grist.json` writes it into a widget made from the
// template. The item names no origin, so each origin's copy is whole.
if (existsSync(join(outDir, "r"))) {
  console.error("::error::r/ collides with a page of apps/www. Refusing to publish.")
  process.exit(1)
}
console.log(`\nRegistry: ${writeRegistry(join(outDir, "r"))}`)

// Every routing file in ./site is written below, by this script. One in what
// the docs, the widgets, grist-static or the template preview built would
// decide what every path of the origin answers: refused.
const routing = routingFiles(outDir)
if (routing.length) {
  console.error(`::error::the built site holds routing files only this script may write: ${routing.join(", ")}. Refusing to publish.`)
  process.exit(1)
}

// GitHub Pages runs everything through Jekyll by default, which silently drops
// any top-level directory starting with `_` — including Next's own `_next/`
// static asset folder. Without this every page loads and every asset 404s.
// Harmless on hosts that don't use Jekyll, so it is written unconditionally.
writeFileSync(join(outDir, ".nojekyll"), "")

// Response headers for Cloudflare Pages (GitHub Pages ignores the file):
// hardening everywhere, the docs framed only by the site itself, widgets
// embeddable by any Grist, and grist-static readable cross-origin for
// widgets' own demo pages (scripts/site/headers.mjs).
writeFileSync(join(outDir, "_headers"), siteHeaders({ noindex: target.noindex }))

// Pages that left the site: a one-line page at each old path sends the
// reader on, the same on both origins (scripts/site/redirects.mjs).
for (const [path, html] of redirectFiles(siteBase)) {
  const file = join(outDir, path)
  if (existsSync(file)) {
    console.error(`::error::redirect source ${path} is still a real page. Remove the page or the redirect.`)
    process.exit(1)
  }
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, html)
}

// No CNAME is written. Setting a custom domain on a GitHub Pages site makes
// GitHub 301 that site's github.io URL to the custom domain, which would
// collapse the two origins back into one. gristwidgets.com is served by
// Cloudflare Pages instead, which owns its own domain config.

// Size and file count against the hosts' limits (scripts/site/budget.mjs).
const budget = assess(measure(outDir))
for (const line of budget.lines) console.log(budget.level === "ok" ? line : `::warning::${line}`)
if (process.env.GITHUB_STEP_SUMMARY) {
  const { appendFileSync } = await import("node:fs")
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Site budget\n\n${budget.lines.join("\n\n")}\n`)
}
if (budget.level === "over") process.exit(1)

console.log(`\n✅ site/ ready (base: ${siteBase || "/"})`)
