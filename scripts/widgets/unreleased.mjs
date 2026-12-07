#!/usr/bin/env node
// node scripts/widgets/unreleased.mjs <widgets-dist checkout> [--summary | --summary-to <file>] [slug ...]
//
// The catalog widgets whose build differs from their release of the same
// version (ADR 0026, decision 2): a change merged since, through the SDK,
// `_shared/` or the widget's own code, that no release carries yet. Each
// widget must be built first (`widgets/<slug>/dist`), as the release builds
// it; the build is deterministic, so an unchanged widget compares equal, file
// for file.
//
// Prints the slugs, one per line, or with --summary a Markdown report for a
// job summary; --summary-to appends that report to a file and still prints
// the slugs (one pass: each widget's declaration is loaded once). Never fails on a difference: it reports, and the "Unreleased
// widget changes" pull request (.github/workflows/unreleased-widgets.yml)
// carries them. A widget whose declared version isn't released yet is left
// out: the merge releases it. So is one without a build.
//
// A widget whose demo document on widgets-dist was made from another
// declaration or other demo data (demos.mjs's hash) is listed too: its demo
// is made again only at its release, and its demo data isn't in its build.

import { appendFileSync, existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { declaredDemo, demosToMake } from "./demos.mjs"
import { declaredVersions, releasedVersions, SLUG } from "./dist.mjs"

/** Files the release job adds next to the build (scripts/widgets/release.mjs). */
export const RELEASE_ONLY = new Set(["release.json", "CHANGELOG.md"])

function files(dir, base = dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, e.name)
    if (e.isDirectory()) files(path, base, out)
    else out.push(relative(base, path).split("\\").join("/"))
  }
  return out
}

/** The paths that differ between a build and a released version: none when the same. */
export function buildDifferences(buildDir, releasedDir) {
  const built = new Set(files(buildDir))
  const released = new Set(files(releasedDir).filter((f) => !RELEASE_ONLY.has(f)))
  const out = []
  for (const f of [...new Set([...built, ...released])].sort()) {
    if (!built.has(f) || !released.has(f)) out.push(f)
    else if (statSync(join(buildDir, f)).size !== statSync(join(releasedDir, f)).size || !readFileSync(join(buildDir, f)).equals(readFileSync(join(releasedDir, f)))) out.push(f)
  }
  return out
}

/**
 * `[{ slug, version, differences }]`: the widgets built in `widgetsDir`
 * whose build differs from `distDir/<slug>/<version>/`, for their declared
 * version. `only` limits it to those slugs.
 */
export function unreleasedChanges({ widgetsDir, distDir, only }) {
  const declared = declaredVersions(widgetsDir)
  const released = releasedVersions(distDir)
  const out = []
  for (const [slug, version] of Object.entries(declared).sort(([a], [b]) => a.localeCompare(b))) {
    if (only && !only.includes(slug)) continue
    if (!(released[slug] ?? []).includes(version)) continue
    const build = join(widgetsDir, slug, "dist")
    if (!existsSync(join(build, "index.html"))) continue
    const differences = buildDifferences(build, join(distDir, slug, version))
    if (differences.length) out.push({ slug, version, differences })
  }
  return out
}

/** The stored demo document a widget's release would make again. */
export const DEMO_DIFFERENCE = "demo/demo.grist (its demo data or declaration)"

/**
 * `changes` with every widget whose served demo document differs from what
 * its declaration and demo data would make (`read(slug)` gives those, as
 * demos.mjs reads them): released at its declared version, with a demo
 * document stored or not.
 */
export async function withStaleDemos(changes, { widgetsDir, distDir, only, read = (slug) => declaredDemo(slug, widgetsDir) }) {
  const declared = declaredVersions(widgetsDir)
  const released = releasedVersions(distDir)
  const out = changes.map((c) => ({ ...c, differences: [...c.differences] }))
  for (const [slug, version] of Object.entries(declared).sort(([a], [b]) => a.localeCompare(b))) {
    if (only && !only.includes(slug)) continue
    if (!(released[slug] ?? []).includes(version)) continue
    // A widget whose declaration or demo data doesn't load is listed, not
    // the run stopped: the others' changes still get raised.
    let difference = null
    try {
      if (demosToMake([await read(slug)], distDir).length) difference = DEMO_DIFFERENCE
    } catch (e) {
      difference = `demo unreadable: ${String(e?.message ?? e).split("\n")[0].slice(0, 200)}`
    }
    if (!difference) continue
    const entry = out.find((c) => c.slug === slug)
    if (entry) entry.differences.push(difference)
    else out.push({ slug, version, differences: [difference] })
  }
  return out.sort((a, b) => a.slug.localeCompare(b.slug))
}

/** The job summary's Markdown for `changes`. */
export function summary(changes) {
  if (!changes.length) return "### Unreleased widget changes\n\nEvery widget built here matches its release.\n"
  const lines = changes.map(({ slug, version, differences }) => {
    const shown = differences.slice(0, 3).map((d) => `\`${d}\``).join(", ")
    const more = differences.length > 3 ? ` and ${differences.length - 3} more` : ""
    return `- **${slug}**: differs from its release ${version} (${shown}${more})`
  })
  return [
    "### Unreleased widget changes",
    "",
    "These widgets' builds, or the demo documents their demo data or declaration would make, differ from their release of the same version: once merged, no release carries the change. The daily \"Unreleased widget changes\" pull request will raise them (ADR 0026). Raise a version here instead if the change should go out with this merge.",
    "",
    ...lines,
    "",
  ].join("\n")
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const asSummary = args.includes("--summary")
  const to = args.indexOf("--summary-to")
  const summaryFile = to >= 0 ? args[to + 1] : null
  if (to >= 0 && !summaryFile) {
    console.error("--summary-to needs a file")
    process.exit(2)
  }
  const [distArg, ...rest] = args.filter((a, i) => a !== "--summary" && (to < 0 || (i !== to && i !== to + 1)))
  if (!distArg) {
    console.error("Usage: node scripts/widgets/unreleased.mjs <widgets-dist checkout> [--summary | --summary-to <file>] [slug ...]")
    process.exit(2)
  }
  for (const slug of rest) {
    if (!SLUG.test(slug)) {
      console.error(`not a widget slug: ${slug}`)
      process.exit(2)
    }
  }
  const repoRoot = resolve(fileURLToPath(new URL("../..", import.meta.url)))
  const where = { widgetsDir: join(repoRoot, "widgets"), distDir: resolve(distArg), only: rest.length ? rest : undefined }
  const changes = await withStaleDemos(unreleasedChanges(where), where)
  if (summaryFile) appendFileSync(summaryFile, summary(changes))
  process.stdout.write(asSummary ? summary(changes) : changes.map((c) => `${c.slug}\n`).join(""))
}
