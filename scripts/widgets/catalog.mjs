#!/usr/bin/env node
// The catalog, read from the widgets' own files (plan to 0.8.0, M2): each
// widget's SPEC.md (front matter; Job, Columns, Access, Network), its
// package.json (version, description, licence) and its CHANGELOG.md. One
// source for every list of the catalog:
//
//   node scripts/widgets/catalog.mjs --www <file>
//        the JSON the docs site's /widgets/ pages are built from (apps/www's
//        prebuild and predev)
//
// and scripts/build-site.mjs, through writeSiteCatalog, writes
// /widgets/catalog.json, the same list for agents and other tools, and
// /widgets/grist-widgets.json, Grist's widget list, with each origin's install
// URLs (ADR 0038). Only the site build knows what is released (from the release
// branch), so only it writes that list.
//
// Drafts and retired widgets are left out of the catalog (they stay in Grist's
// list, unpublished, once released). The install URL is on gristwidgets.com,
// with the github.io copy as the alternative.

import { mkdirSync, readFileSync, existsSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { CATEGORIES, changelogEntries, columnSpec, columnsSection, listWidgets, parseFrontMatter, WIDGETS_DIR } from "./check-widgets.mjs"
import { ADDRESS } from "./dist.mjs"

// The production origins (ADR 0031, decision 5): a publication passes the
// repository's variables (publish.yml); unset, this repository's own.
const origin = (value, fallback) => (value?.trim() || fallback).replace(/\/+$/, "")
export const ORIGINS = {
  primary: origin(process.env.WWW_CANONICAL_ORIGIN, "https://gristwidgets.com"),
  alternate: origin(process.env.SITE_ALTERNATE_ORIGIN, "https://arthurblanchon.github.io/grist-widget-sdk"),
}
export const SOURCE_URL = "https://github.com/ArthurBlanchon/grist-widget-sdk/tree/main/widgets"
const LISTED = new Set(["beta", "stable"])

/** What the site calls each of check-widgets' categories. */
export const CATEGORY_LABELS = {
  visualisation: "Visualisation",
  "data-entry": "Data entry",
  documents: "Documents",
  planning: "Planning",
  maps: "Maps",
  files: "Files",
  integrations: "Integrations",
  ai: "AI",
  "data-quality": "Data quality",
}
for (const c of CATEGORIES) if (!CATEGORY_LABELS[c]) throw new Error(`catalog.mjs: no label for the category ${c}`)
const RECENT_CHANGES = 5

/** The text of a spec's `## <name>` section, or "". */
export function section(body, name) {
  const re = new RegExp(`^## ${name}[ \\t]*\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, "m")
  return re.exec(`${body}\n`)?.[1].trim() ?? ""
}

/** The columns a spec's Columns table documents (check-widgets' reading of it). */
export function columnRows(body) {
  return columnsSection(body).rows.map(columnSpec).map(({ unknown: _, ...c }) => c)
}

/** The newest entries of a CHANGELOG.md that say something of the widget: version, date (when its heading has one), text. */
export function recentChanges(text, count = RECENT_CHANGES) {
  const dates = new Map(
    [...text.matchAll(/^## (\d+\.\d+\.\d+)\b[^\n]*?\((\d{4}-\d{2}-\d{2})\)/gm)].map((m) => [m[1], m[2]]),
  )
  return changelogEntries(text)
    // Changesets' words for a widget that only follows the common number.
    .filter(([, body]) => body !== "No changes in this release.")
    .slice(0, count)
    .map(([version, body]) => ({ version, date: dates.get(version) ?? null, text: body }))
}

/** One widget's catalog entry, from its folder. */
export function catalogEntry(slug, dir = join(WIDGETS_DIR, slug)) {
  const { data, body } = parseFrontMatter(readFileSync(join(dir, "SPEC.md"), "utf8"))
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"))
  const changelog = join(dir, "CHANGELOG.md")
  const columns = columnRows(body)
  const columnsProse = columnsSection(body).prose
  const path = `/widgets/${slug}/`
  return {
    slug,
    title: data.title,
    category: data.category,
    categoryLabel: CATEGORY_LABELS[data.category] ?? data.category,
    status: data.status,
    access: data.access,
    // A document can hold it (ADR 0038).
    saved: Boolean(data.saved),
    description: pkg.description,
    license: pkg.license ?? null,
    job: section(body, "Job"),
    columns,
    // What the section says besides its table: how the columns work together,
    // or why a widget maps none.
    columnsNote: columnsProse || null,
    accessNote: section(body, "Access"),
    network: section(body, "Network") || null,
    version: pkg.version,
    path,
    installUrl: `${ORIGINS.primary}${path}${ADDRESS}/`,
    alternateUrl: `${ORIGINS.alternate}${path}${ADDRESS}/`,
    source: `${SOURCE_URL}/${slug}`,
    changes: existsSync(changelog) ? recentChanges(readFileSync(changelog, "utf8")) : [],
  }
}

/** Every widget's entry, drafts and retired ones included, by title. */
export function readWidgets(widgetsDir = WIDGETS_DIR) {
  return listWidgets(widgetsDir)
    // A folder without a spec (one left behind with only node_modules) isn't a widget.
    .filter((slug) => existsSync(join(widgetsDir, slug, "SPEC.md")))
    .map((slug) => catalogEntry(slug, join(widgetsDir, slug)))
    .sort((a, b) => a.title.localeCompare(b.title))
}

/** The listed widgets (beta and stable): the catalog. */
export function readCatalog(widgetsDir = WIDGETS_DIR) {
  return readWidgets(widgetsDir).filter((w) => LISTED.has(w.status))
}

/** A widget's id in Grist's widget list (ADR 0038). */
export const gristWidgetId = (slug) => `@grist-widgets/${slug}/${ADDRESS}`

/** A spec's columns in the form `grist.ready()` takes, which Grist's list takes too (ICustomWidget). */
export const gristColumns = (columns) =>
  columns.map((c) => ({ name: c.name, type: c.types.join(","), optional: !c.required, allowMultiple: c.multiple, description: c.use }))

/**
 * The list Grist's widget gallery reads, at the install URLs of `origin`: the
 * origin serving the list, so each copy works if the other is down.
 *
 * Grist keeps a gallery widget's `widgetId` in the document, without its URL,
 * and looks the URL up in this list each time the document loads it
 * (grist-core's CustomWidgetGallery and WidgetFrame). So a released widget
 * stays in the list for good, and only a listed one is `published` (offered in
 * the gallery). One whose folder is gone fails: its id would vanish, and every
 * document using it would go blank. A retired widget keeps its folder.
 *
 * `released` is what the site serves, `{ slug: { version, columns } }`: the
 * columns as its release recorded them (release.json), since the spec may be
 * ahead. The spec's stand in for a release that recorded none. A listed widget
 * not released yet is there too.
 */
export function gristWidgetList(widgets, origin, released = {}) {
  const base = origin.replace(/\/$/, "")
  const known = new Set(widgets.map((w) => w.slug))
  const orphans = Object.keys(released).filter((slug) => !known.has(slug))
  if (orphans.length) {
    throw new Error(
      `released widgets without a widgets/<slug>/ folder: ${orphans.join(", ")}. ` +
        "Their ids must stay in Grist's list (ADR 0038): keep the folder, with status: retired.",
    )
  }
  return widgets
    .filter((w) => released[w.slug] || LISTED.has(w.status))
    .map((w) => {
      const { version = w.version, columns = gristColumns(w.columns) } = released[w.slug] ?? {}
      return {
        name: w.title,
        url: `${base}${w.path}${ADDRESS}/`,
        widgetId: gristWidgetId(w.slug),
        published: LISTED.has(w.status),
        accessLevel: w.access,
        // What Grist's AI tools map, before the widget runs.
        ...(columns.length ? { columns } : {}),
        // The SDK shows its own connecting screen until Grist is ready
        // (create-grist-widget's manifest says the same).
        renderAfterReady: false,
        description: w.description,
        authors: [{ name: "grist-widget-sdk", url: `${ORIGINS.primary}/widgets/` }],
        lastUpdatedAt: w.changes[0]?.date ? `${w.changes[0].date}T00:00:00.000Z` : undefined,
        gristWidgetSdk: {
          schema: 1,
          channel: ADDRESS,
          version,
          repository: w.source,
          license: w.license ?? undefined,
        },
      }
    })
}

const json = (value) => `${JSON.stringify(value, null, 2)}\n`

/** Writes catalog.json (the listed widgets) and grist-widgets.json (see gristWidgetList) into `dir`, for `origin`. */
export function writeSiteCatalog(dir, origin, { widgets = readWidgets(), released = {} } = {}) {
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, "catalog.json"), json(widgets.filter((w) => LISTED.has(w.status))))
  writeFileSync(join(dir, "grist-widgets.json"), json(gristWidgetList(widgets, origin, released)))
}

function main(argv) {
  const i = argv.indexOf("--www")
  const www = i === -1 ? null : argv[i + 1]
  if (!www) {
    console.error("Usage: catalog.mjs --www <file>")
    process.exit(2)
  }
  const catalog = readCatalog()
  mkdirSync(dirname(resolve(www)), { recursive: true })
  writeFileSync(www, json(catalog))
  console.log(`catalog: ${catalog.length} widgets`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2))
