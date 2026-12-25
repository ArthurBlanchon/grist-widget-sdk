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
import { redirectFiles, supersededVersionPage } from "./site/redirects.mjs"
import { projectFunctions, routingFiles } from "./site/routing.mjs"
import { devPointerPage, siteTarget } from "./site/targets.mjs"
import { assess, measure } from "./site/budget.mjs"
import { writeSiteCatalog } from "./widgets/catalog.mjs"
import { writeRegistry } from "./widgets/registry.mjs"
import { declaredVersions, latestVersion, majorChannels, RELEASE_BRANCH, releasedVersions, supersededVersions, unreleased } from "./widgets/dist.mjs"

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
// (scripts/widgets/dist.mjs): the newest version of each major at
// /widgets/<slug>/<version>/ and /widgets/<slug>/v<major>/, the install URL
// (ADR 0013); the newest of all at /widgets/<slug>/latest/; a page leading to
// the major's channel at each older version's address (ADR 0025); and the
// source being built at /widgets/<slug>/dev/: on main, what is merged and not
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
  mkdirSync(out)
  const declared = declaredVersions(join(repoRoot, "widgets"))

  const distDir = await fetchReleasedWidgets(join(scratch, "dist"))
  const missing = unreleased(declared, releasedVersions(distDir))
  if (missing.length && target.failOnUnreleased) {
    throw new Error(
      `the tree declares widget versions ${RELEASE_BRANCH} doesn't have: ` +
        `${missing.map((m) => `${m.slug}@${m.version}`).join(", ")} (the release job builds them; a ${target.target} build never does)`,
    )
  }

  const versions = {}
  for (const [slug, list] of Object.entries(releasedVersions(distDir))) {
    // On dev, a version not released yet replaces the one it follows too.
    const next = target.serveUnreleased ? missing.filter((m) => m.slug === slug).map((m) => m.version) : []
    const superseded = supersededVersions([...list, ...next])
    for (const [v, channel] of Object.entries(superseded)) {
      mkdirSync(join(out, slug, v), { recursive: true })
      writeFileSync(join(out, slug, v, "index.html"), supersededVersionPage(channel))
    }
    versions[slug] = list.filter((v) => !(v in superseded))
    for (const v of versions[slug]) cpSync(join(distDir, slug, v), join(out, slug, v), { recursive: true })
  }
  // /dev/: every widget built from the source this build has. A version that
  // isn't released yet (a pull request's preview, a local run, dev) is that
  // build. Production builds nothing from source: /dev/ says where dev is.
  for (const slug of Object.keys(declared)) {
    if (!target.buildSource) {
      mkdirSync(join(out, slug, "dev"), { recursive: true })
      writeFileSync(join(out, slug, "dev", "index.html"), devPointerPage(target.devUrl, slug))
      continue
    }
    console.log(`Building ${slug} from source at /widgets/${slug}/dev/`)
    execFileSync(
      "pnpm",
      ["--filter", `@grist-widgets/${slug}`, "exec", "vite", "build", "--outDir", join(out, slug, "dev"), "--emptyOutDir"],
      { cwd: repoRoot, stdio: "inherit" },
    )
  }
  for (const { slug, version } of target.serveUnreleased ? missing : []) {
    console.log(`${slug}@${version} is not released yet: this build serves its source build there`)
    cpSync(join(out, slug, "dev"), join(out, slug, version), { recursive: true })
    versions[slug] = [...(versions[slug] ?? []), version]
  }
  for (const [slug, list] of Object.entries(versions)) {
    cpSync(join(out, slug, latestVersion(list)), join(out, slug, "latest"), { recursive: true })
    for (const [channel, version] of Object.entries(majorChannels(list))) {
      cpSync(join(out, slug, version), join(out, slug, channel), { recursive: true })
    }
    // The releases a page opened outside Grist lists (grist-widget-sdk/app's
    // ReleasePage): newest first, each with where it is served.
    const releases = [...list].reverse().map((version) => {
      const meta = join(out, slug, version, "release.json")
      const released = existsSync(meta) ? JSON.parse(readFileSync(meta, "utf8")).released : null
      return { version, publishedAt: released ?? new Date().toISOString(), path: `${version}/` }
    })
    writeFileSync(join(out, slug, "versions.json"), `${JSON.stringify(releases, null, 2)}\n`)
  }
  // Each widget's demo page: the demo document the release job made
  // (scripts/widgets/demos.mjs), in grist-static.
  for (const slug of Object.keys(versions)) {
    const demo = distDir && join(distDir, slug, "demo")
    if (!demo || !existsSync(join(demo, "demo.grist")) || !existsSync(join(demo, "demo.json"))) continue
    const { title } = JSON.parse(readFileSync(join(demo, "demo.json"), "utf8"))
    mkdirSync(join(out, slug, "demo"), { recursive: true })
    cpSync(join(demo, "demo.grist"), join(out, slug, "demo", "demo.grist"))
    // On the newest major's channel, the install URL (ADR 0013).
    const channel = Object.keys(majorChannels(versions[slug])).at(-1)
    writeFileSync(join(out, slug, "demo", "index.html"), demoPageHtml({ title, widget: `../${channel}/`, gristStatic: gristStaticBase }))
  }
  // Each widget's major channels and the version each serves: Grist's widget
  // list keeps an id for each (scripts/widgets/catalog.mjs, ADR 0014).
  const channels = Object.fromEntries(Object.entries(versions).map(([slug, list]) => [slug, majorChannels(list)]))
  // The columns its newest release recorded, for the same list; none for a
  // version released before release.json had them, or built here from source.
  const columns = Object.fromEntries(
    Object.keys(versions).map((slug) => {
      const meta = join(out, slug, "latest", "release.json")
      return [slug, existsSync(meta) ? JSON.parse(readFileSync(meta, "utf8")).columns : undefined]
    }),
  )
  return { out, channels, columns }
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
const { out: catalogOut, channels: catalogChannels, columns: catalogColumns } = await buildCatalogWidgets()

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
// /widgets/<slug>/ (its index.html): each widget's channels, versions and demo
// go next to that page. Nothing of Next's may be overwritten.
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
// origin's install URLs and an id per released major (ADR 0014).
for (const file of ["catalog.json", "grist-widgets.json"]) {
  if (existsSync(join(outDir, "widgets", file))) {
    console.error(`::error::widgets/${file} collides with a page of apps/www. Refusing to publish.`)
    process.exit(1)
  }
}
writeSiteCatalog(join(outDir, "widgets"), siteUrl, { channels: catalogChannels, columns: catalogColumns })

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
