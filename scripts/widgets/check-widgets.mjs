#!/usr/bin/env node
// Checks every catalog widget (widgets/<slug>/, not _shared) against the rules
// of the widget factory plan that need no browser:
//
// - its package.json: private, MIT, named @grist-widgets/<slug>;
// - its SPEC.md: the front matter (slug, title, category, status, access),
//   the required sections, and acceptance criteria AC-n, each named by a
//   test (`it("AC-n …")`, or `it("AC-1, AC-3 …")`) in the widget's src/,
//   or said to have none, with where its proof is (ADR 0032);
// - its declaration, imported (not parsed) through the widget's own Vite
//   config: the same title and access as the spec, every declared column in
//   the spec's Columns table;
// - its code (src/, tests and demo data aside): no hard-coded colour, no pixel size and no
//   arbitrary Tailwind value, since the theme in widgets/_shared/ is the only
//   place they live (ADR 0008).
//
// With --sizes, after the widgets are built, also the licences of what each
// widget ships (dist/licenses.json, against ALLOWED_LICENCES), and its JavaScript
// (gzipped) against its budget: `bundle-kb` in its spec's front matter, or
// DEFAULT_BUNDLE_KB. A heavier budget is a choice its spec states. And
// nothing in dist/ but its index.html, which alone carries the widget's
// policy (ADR 0016), and the types a build ships (dist.mjs's SHIPPED).
//
// Usage: node scripts/widgets/check-widgets.mjs [--sizes] [slug...]

import { existsSync, readdirSync, readFileSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { jsGzipBytes } from "../ci/size-budget.mjs"
import { parseCspExtra, PLUGIN_API_URL, specCsp } from "../../packages/create-grist-widget/src/csp.mjs"
import { checkShippedPluginApi, PLUGIN_API_FILE } from "../../packages/create-grist-widget/src/plugin-api.mjs"
import {
  ACCESS,
  columnProblems,
  columnsTableProblems,
  criteriaProblems,
  identityProblems,
  loadDeclaration,
  NO_STANDARD_SECTION,
  parseFrontMatter,
  sections,
  specColumns,
  srcFilesOf,
  standardProblems,
  testsOf,
} from "../../packages/create-grist-widget/src/spec.mjs"
import { reportUrlFor } from "../../widgets/_shared/report.mjs"
import { strayFiles, UNRELEASED_PLACEHOLDER } from "./dist.mjs"

// The spec's own rules are the CLI's (`create-grist-widget spec`): the
// catalog's scripts read them from here.
export {
  ACCESS,
  columnSpec,
  columnsSection,
  criteria,
  GRIST_TYPES,
  namesTest,
  parseFrontMatter,
  sections,
  specColumns,
  STANDARD_CRITERIA,
  standardCriteria,
  untestedCriteria,
} from "../../packages/create-grist-widget/src/spec.mjs"

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..")
export const WIDGETS_DIR = join(repoRoot, "widgets")

export const CATEGORIES = [
  "visualisation",
  "data-entry",
  "documents",
  "planning",
  "maps",
  "files",
  "integrations",
  "ai",
  "data-quality",
]
export const STATUSES = ["draft", "beta", "stable", "retired"]
export const SECTIONS = ["Job", "Columns", "Access", "Acceptance criteria", "Out of scope"]

/** A widget's JavaScript budget, gzipped, unless its spec sets `bundle-kb`: the Kanban board is 98.5 KB. */
export const DEFAULT_BUNDLE_KB = 125

/**
 * The bridge's weight, added to every widget's budget while the SDK reads a
 * cell in two ways (ADR 0036), 4.5 KB, and its write door serves only one
 * (ADR 0037), 1.1 KB: no widget chose them. It goes, like the template's
 * (size-budget.mjs), in the pull request that removes the old reading, where
 * every widget fits its own spec's budget again. Nothing is released to npm
 * or the site before that.
 */
const BRIDGE_KB = 6

/** Problems with a built widget's size against its budget. */
export async function checkSize(slug, spec, dir = join(WIDGETS_DIR, slug)) {
  const dist = join(dir, "dist")
  if (!existsSync(dist)) return [`dist/ is missing: build the widget before --sizes`]
  const budget = Number(spec.data["bundle-kb"] ?? DEFAULT_BUNDLE_KB)
  if (!Number.isFinite(budget) || budget <= 0) return ["SPEC.md: bundle-kb must be a positive number"]
  // Grist's plugin API, shipped with every widget, isn't the widget's weight: the pinned file, minified, or a problem.
  const api = join(dist, PLUGIN_API_FILE)
  const problems = existsSync(api) ? await checkShippedPluginApi(readFileSync(api)) : [`dist/${PLUGIN_API_FILE} is missing: the page's plugin API`]
  const kb = jsGzipBytes(dist, [PLUGIN_API_FILE]) / 1000
  console.log(`  ${slug}: ${kb.toFixed(1)} KB of JavaScript (gzip), budget ${budget} KB`)
  return kb > budget + BRIDGE_KB ? [...problems, `bundle: ${kb.toFixed(1)} KB gzipped, over its ${budget} KB budget plus the bridge's ${BRIDGE_KB} KB`] : problems
}

/**
 * The licences a widget may ship code under (widgets/AGENTS.md): permissive
 * ones, and the Open Font License for fonts. Copyleft, weak or strong (MPL,
 * EPL, LGPL, GPL), is refused: a widget is copied into documents, sites and
 * forks without its source alongside.
 */
export const ALLOWED_LICENCES = ["MIT", "ISC", "BSD-2-Clause", "BSD-3-Clause", "Apache-2.0", "0BSD", "Unlicense", "CC0-1.0", "BlueOak-1.0.0", "OFL-1.1"]

/**
 * Whether an SPDX expression allows shipping: parsed with its precedence
 * (AND binds tighter than OR, parentheses group), an OR needing one allowed
 * side and an AND both. Anything it can't parse (WITH, a stray word,
 * "Unknown") is refused.
 */
export function licenceAllowed(expression, allowed = ALLOWED_LICENCES) {
  const tokens = String(expression).match(/\(|\)|[^\s()]+/g) ?? []
  let at = 0
  const peek = () => tokens[at]
  const fail = () => {
    throw new Error("unparsable")
  }
  const primary = () => {
    const t = tokens[at++]
    if (t === "(") {
      const value = or()
      if (tokens[at++] !== ")") fail()
      return value
    }
    if (!t || t === ")" || /^(AND|OR|WITH)$/i.test(t)) fail()
    return allowed.includes(t)
  }
  const and = () => {
    let value = primary()
    while (peek() && /^AND$/i.test(peek())) {
      at++
      value = primary() && value
    }
    return value
  }
  const or = () => {
    let value = and()
    while (peek() && /^OR$/i.test(peek())) {
      at++
      value = and() || value
    }
    return value
  }
  try {
    const value = or()
    return at === tokens.length && tokens.length > 0 && value
  } catch {
    return false
  }
}

/** Problems with the licences of what a built widget ships (dist/licenses.json, from create-grist-widget's src/vite.mjs). */
export function checkLicences(dir) {
  const file = join(dir, "dist", "licenses.json")
  if (!existsSync(file)) return ["dist/licenses.json is missing: build the widget before --sizes"]
  return JSON.parse(readFileSync(file, "utf8"))
    .filter((p) => !licenceAllowed(p.license))
    .map((p) => `licence: ${p.name}@${p.version} is ${p.license}, not on the allow list (${ALLOWED_LICENCES.join(", ")})`)
}

/** Every entry under `dir`, as a path relative to it; a symbolic link is kept as one, not followed. */
function entries(dir, rel = "") {
  return readdirSync(join(dir, rel), { withFileTypes: true }).flatMap((e) => {
    const path = rel ? `${rel}/${e.name}` : e.name
    if (e.isSymbolicLink()) return [{ path, link: true }]
    return e.isDirectory() ? entries(dir, path) : [{ path, link: false }]
  })
}

/** Problems with what a built widget ships: its index.html, the page that carries its policy, and the types a build ships. */
export function checkDocuments(dir) {
  const dist = join(dir, "dist")
  if (!existsSync(dist)) return ["dist/ is missing: build the widget before --sizes"]
  const all = entries(dist)
  return [
    ...all.filter((e) => e.link).map((e) => `dist/${e.path}: a symbolic link`),
    ...strayFiles(all.filter((e) => !e.link).map((e) => e.path)).map(
      (p) => `dist/${p}: not a type a widget's build ships (dist.mjs's SHIPPED): a page other than its index.html would carry no Content Security Policy (ADR 0016)`,
    ),
  ]
}

/** The catalog widgets' slugs. */
export function listWidgets(dir = WIDGETS_DIR) {
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith("_") && !e.name.startsWith("."))
    .map((e) => e.name)
    .sort()
}

const DESIGN_RULES = [
  [/#[0-9a-fA-F]{3,8}\b/, "a hard-coded colour (use a theme token)"],
  [/\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(/, "a hard-coded colour (use a theme token)"],
  [/\b\d+(?:\.\d+)?px\b/, "a size in pixels (use Tailwind's scale)"],
  [/\b[\w:-]+-\[[^\]]+\]/, "an arbitrary Tailwind value (use the theme's scale)"],
]

/** `[line, reason]` for every design rule a source text breaks. */
export function designViolations(text) {
  const found = []
  text.split("\n").forEach((line, i) => {
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) return
    for (const [re, reason] of DESIGN_RULES) if (re.test(line)) found.push([i + 1, reason])
  })
  return found
}

/** Problems found without loading the widget: package, spec, criteria, design. */
export function checkStatic(slug, dir = join(WIDGETS_DIR, slug)) {
  const problems = []
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"))
  if (pkg.name !== `@grist-widgets/${slug}`) problems.push(`package.json: name must be @grist-widgets/${slug}`)
  if (pkg.private !== true) problems.push("package.json: must be private")
  if (pkg.license !== "MIT") problems.push("package.json: license must be MIT (ADR 0007)")

  const specPath = join(dir, "SPEC.md")
  if (!existsSync(specPath)) return { problems: [...problems, "SPEC.md is missing"], spec: null }
  const { data, body } = parseFrontMatter(readFileSync(specPath, "utf8"))
  if (!data) return { problems: [...problems, "SPEC.md: no front matter"], spec: null }
  if (data.slug !== slug) problems.push(`SPEC.md: slug must be ${slug}`)
  if (!data.title) problems.push("SPEC.md: no title")
  if (!CATEGORIES.includes(data.category)) problems.push(`SPEC.md: category must be one of ${CATEGORIES.join(", ")}`)
  if (!STATUSES.includes(data.status)) problems.push(`SPEC.md: status must be one of ${STATUSES.join(", ")}`)
  if (!ACCESS.includes(data.access)) problems.push(`SPEC.md: access must be one of ${ACCESS.join(", ")}`)
  const have = sections(body)
  for (const s of SECTIONS) if (!have.includes(s)) problems.push(`SPEC.md: no "## ${s}" section`)
  // The Content Security Policy's additions (packages/create-grist-widget/src/csp.mjs), and
  // the source page's only outside script, Grist's plugin API: the build
  // replaces it with the copy it ships (plugin-api.mjs, next to it).
  const csp = parseCspExtra(specCsp(readFileSync(specPath, "utf8")))
  problems.push(...csp.problems.map((p) => `SPEC.md: ${p}`))
  const html = existsSync(join(dir, "index.html")) ? readFileSync(join(dir, "index.html"), "utf8") : ""
  for (const m of html.matchAll(/<script[^>]*\bsrc=["']([^"']+)["']/g)) {
    if (/^(https?:)?\/\//.test(m[1]) && m[1] !== PLUGIN_API_URL) problems.push(`index.html: a script from ${m[1]}, which the policy refuses`)
  }
  const pluginApiTag = `<script src="${PLUGIN_API_URL}"></script>`
  if (html && html.split(pluginApiTag).length !== 2) problems.push(`index.html: needs ${pluginApiTag} once, exactly, for the build to replace it`)
  // What the widget's code calls needs its csp: (ADR 0016), or it fails only in production.
  const code = srcFilesOf(dir).filter((f) => !/\.test\.[tj]sx?$/.test(f)).map((f) => readFileSync(f, "utf8")).join("\n")
  const connect = csp.extra["connect-src"] ?? []
  if (/\b(fetchAttachmentBlob|uploadAttachment|fetchWithAuth|getAttachmentUrl)\b/.test(code) && !connect.includes("grist")) {
    problems.push("SPEC.md: the code calls Grist's REST API (attachments, fetchWithAuth): csp: needs connect-src grist")
  }
  if (/@shared\/ui\/map\b/.test(code) && !connect.includes("https://*.basemaps.cartocdn.com")) {
    problems.push("SPEC.md: the code draws a map (@shared/ui/map): csp: needs connect-src https://basemaps.cartocdn.com https://*.basemaps.cartocdn.com")
  }
  // In a widget saved in the document, Grist's own "Open configuration" does nothing.
  if (/\bsettingsView\(/.test(code) && !/<SettingsButton\b/.test(code)) problems.push("the widget has settings and no <SettingsButton /> (@shared/grist/settings-view) to open them")
  problems.push(...columnsTableProblems(body))
  // pnpm new-widget's placeholders, which the catalog would publish as written.
  if (data.status !== "draft") {
    const changelog = join(dir, "CHANGELOG.md")
    for (const [file, text] of [
      ["SPEC.md", body],
      ["package.json's description", pkg.description ?? ""],
      ["CHANGELOG.md", existsSync(changelog) ? readFileSync(changelog, "utf8") : ""],

    ]) {
      // new-widget's placeholders: "TODO:", a "| TODO |" cell, a "- TODO" item.
      if (/\bTODO(?::|\s*\||\s*$)/m.test(text)) problems.push(`${file}: a TODO is left (new-widget's placeholder), and the widget isn't a draft`)
    }
    // demo.ts: new-widget's own placeholder only (demo rows may say TODO).
    const demoFile = join(dir, "src", "app", "demo.ts")
    if (existsSync(demoFile) && readFileSync(demoFile, "utf8").includes("TODO: realistic rows")) {
      problems.push("src/app/demo.ts: a TODO is left (new-widget's placeholder), and the widget isn't a draft")
    }
  }

  const srcFiles = srcFilesOf(dir)
  const tests = testsOf(dir)
  problems.push(...criteriaProblems(body, tests))
  // The standard criteria (ADR 0018): the four listed, and AC-volume's
  // test; the e2e check (--standard) checks the rest.
  problems.push(...standardProblems(body, tests, { required: true }).map((p) => (p === NO_STANDARD_SECTION ? `${p} (ADR 0018; new-widget writes it)` : p)))

  // Tests aside, and the demo data, whose colours are a Grist document's choices.
  for (const file of srcFiles.filter((f) => !/\.test\.[tj]sx?$/.test(f) && !/(^|\/)app\/demo\.ts$/.test(f))) {
    for (const [line, reason] of designViolations(readFileSync(file, "utf8"))) {
      problems.push(`${relative(dir, file)}:${line}: ${reason}`)
    }
  }
  problems.push(...checkChangelog(dir, pkg.version))
  return { problems, spec: { data, body, columns: specColumns(body) } }
}

/**
 * `[version, text]` for each `## <version>` entry of a widget's CHANGELOG.md,
 * in the order written. Code blocks and HTML comments are left out first, so
 * neither a `## 9.9.9` in a code sample nor a `<!-- todo -->` counts.
 */
export function changelogEntries(text) {
  const plain = `${text.replace(/```[\s\S]*?```/g, "").replace(/<!--[\s\S]*?-->/g, "")}\n`
  const out = []
  const re = /^## (\d+\.\d+\.\d+)\b[^\n]*\n([\s\S]*?)(?=^## |(?![\s\S]))/gm
  for (const m of plain.matchAll(re)) out.push([m[1], m[2].trim()])
  return out
}

/**
 * A widget's CHANGELOG.md has an entry for the version its package.json
 * declares, first: what changed for the people using it (plan to 0.8.0, M2).
 */
export function checkChangelog(dir, version) {
  const path = join(dir, "CHANGELOG.md")
  if (!existsSync(path)) return ["CHANGELOG.md is missing (an entry per version, newest first)"]
  const entries = changelogEntries(readFileSync(path, "utf8"))
  if (!entries.length) return ["CHANGELOG.md: no `## x.y.z` entry"]
  if (entries[0][0] !== version) return [`CHANGELOG.md: its first entry is ${entries[0][0]}, not ${version} (package.json's version)`]
  if (!entries[0][1]) return [`CHANGELOG.md: the ${version} entry says nothing`]
  if (entries[0][1].includes(UNRELEASED_PLACEHOLDER))
    return [`CHANGELOG.md: the ${version} entry still has its placeholder line; write what changed for the people using the widget`]
  return []
}

/** Problems between the spec and the widget's declaration, imported through its Vite config. */
export async function checkDeclaration(slug, spec, dir = join(WIDGETS_DIR, slug)) {
  const declaration = await loadDeclaration(dir)
  if (!declaration) return ["src/app/App.tsx: no `widget` declaration (defineGristWidget)"]
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"))
  return declarationProblems({ ...declaration, pkg, spec })
}

/**
 * What differs between a widget's declaration and what the catalog publishes
 * of it: the spec's access, title and Columns table, and package.json's
 * description (the catalog page's and Grist's widget list's).
 */
export function declarationProblems({ options, metadata, pkg, spec }) {
    const problems = identityProblems({ options, metadata, data: spec.data })
    if (metadata.description !== pkg.description) {
      problems.push(`description: package.json says "${pkg.description}", the declaration "${metadata.description}"`)
    }
    // ADR 0019: "Report a problem" leads to this widget's prefilled form.
    const report = reportUrlFor(spec.data.slug, pkg.version)
    if (metadata.reportUrl !== report) problems.push(`reportUrl: the declaration has ${metadata.reportUrl ?? "none"}; write \`reportUrl: reportUrl()\`, from "@shared/report-url"`)
    // ADR 0021: the chrome speaks the catalog's languages, widgets/_shared/i18n.ts's LOCALES.
    if ((metadata.languages ?? []).join() !== "en,fr") {
      problems.push(`languages: the declaration has ${metadata.languages ? JSON.stringify(metadata.languages) : "none"}; write \`languages: LOCALES\`, from "@shared/i18n"`)
    }
    return [...problems, ...columnProblems(options, spec.body)]
}

async function main(argv) {
  const sizes = argv.includes("--sizes")
  const named = argv.filter((a) => !a.startsWith("--"))
  const slugs = named.length ? named : listWidgets()
  let failed = 0
  for (const slug of slugs) {
    const { problems, spec } = checkStatic(slug)
    if (spec) problems.push(...(await checkDeclaration(slug, spec)))
    if (spec && sizes) problems.push(...(await checkSize(slug, spec)), ...checkLicences(join(WIDGETS_DIR, slug)), ...checkDocuments(join(WIDGETS_DIR, slug)))
    if (problems.length) {
      failed++
      console.error(`✗ ${slug}`)
      for (const p of problems) console.error(`  - ${p}`)
    } else console.log(`✓ ${slug}`)
  }
  if (failed) process.exit(1)
}

if (import.meta.url === `file://${process.argv[1]}`) await main(process.argv.slice(2))
