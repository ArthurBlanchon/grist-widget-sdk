// Released widget versions (widget factory plan §7.3, ADR 0009).
//
// A catalog widget is released by raising the `version` in its package.json.
// On a publication's merge to main, publish.yml builds each version
// that isn't released yet, once, into the `widgets-dist` branch:
//
//   widgets-dist/<slug>/<version>/   the build (relative URLs), the widget's
//                                    CHANGELOG.md, and release.json (slug,
//                                    version, commit, released, this
//                                    version's changelog entry as `changes`,
//                                    and the `columns` it maps)
//
// A released version is never rebuilt or replaced, and the branch keeps every
// one. The site build (build-site.mjs) serves the newest version of each major,
// at /widgets/<slug>/<version>/ and /widgets/<slug>/v<major>/ (the install URL,
// ADR 0013), the newest of all at /widgets/<slug>/latest/, and builds
// /widgets/<slug>/dev/ from the source being built (on main: what is merged, not
// released yet). An older version's address leads to its major's channel
// (supersededVersions, ADR 0025).

import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

export const RELEASE_BRANCH = "widgets-dist"
export const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/

/** -1, 0 or 1, for two x.y.z versions. */
export function compareVersions(a, b) {
  const pa = SEMVER.exec(a)
  const pb = SEMVER.exec(b)
  if (!pa || !pb) throw new Error(`not an x.y.z version: ${pa ? b : a}`)
  for (let i = 1; i <= 3; i++) {
    const d = Number(pa[i]) - Number(pb[i])
    if (d) return d < 0 ? -1 : 1
  }
  return 0
}

/** The highest of `versions`, or null. */
export const latestVersion = (versions) => [...versions].sort(compareVersions).at(-1) ?? null

/**
 * `{ "v<major>": version }`: the newest version of each major, the channel a
 * Grist document installs (ADR 0013). It gets every fix of its major and
 * never a breaking change, which takes a new major.
 */
export function majorChannels(versions) {
  const out = {}
  for (const v of [...versions].sort(compareVersions)) out[`v${SEMVER.exec(v)[1]}`] = v
  return out
}

/** `{ version: "v<major>" }`: the versions a newer one of their major replaces on the site, and the channel each leads to (ADR 0025). */
export function supersededVersions(versions) {
  const channels = majorChannels(versions)
  const out = {}
  for (const v of versions) {
    const channel = `v${SEMVER.exec(v)[1]}`
    if (channels[channel] !== v) out[v] = channel
  }
  return out
}

/** `{ slug: [versions] }` released in a checkout of widgets-dist (or {} if none). */
export function releasedVersions(distDir) {
  if (!distDir || !existsSync(distDir)) return {}
  const out = {}
  for (const slug of readdirSync(distDir, { withFileTypes: true })) {
    if (!slug.isDirectory() || slug.name.startsWith(".")) continue
    const versions = readdirSync(join(distDir, slug.name), { withFileTypes: true })
      .filter((v) => v.isDirectory() && SEMVER.test(v.name) && existsSync(join(distDir, slug.name, v.name, "index.html")))
      .map((v) => v.name)
    if (versions.length) out[slug.name] = versions.sort(compareVersions)
  }
  return out
}

/** `{ slug: version }` the widgets in `widgetsDir` declare in their package.json. */
export function declaredVersions(widgetsDir) {
  const out = {}
  for (const e of readdirSync(widgetsDir, { withFileTypes: true })) {
    if (!e.isDirectory() || e.name.startsWith("_") || e.name.startsWith(".")) continue
    const pkgPath = join(widgetsDir, e.name, "package.json")
    if (!existsSync(pkgPath)) continue
    if (!SLUG.test(e.name)) throw new Error(`widgets/${e.name}: not a widget's slug (lowercase words joined by single hyphens)`)
    const { version } = JSON.parse(readFileSync(pkgPath, "utf8"))
    if (!SEMVER.test(version ?? "")) throw new Error(`widgets/${e.name}: version must be x.y.z, not ${version}`)
    out[e.name] = version
  }
  return out
}

/** The declared versions not released yet: `[{ slug, version }]`. */
export function unreleased(declared, released) {
  return Object.entries(declared)
    .filter(([slug, version]) => !(released[slug] ?? []).includes(version))
    .map(([slug, version]) => ({ slug, version }))
}

/**
 * The placeholder changelog line the removed "Unreleased widget changes"
 * pull request wrote (ADR 0026, amended). `checkChangelog` still refuses
 * it, so no version written with it can be released.
 */
export const UNRELEASED_PLACEHOLDER = "- (To write: what changed for the people using the widget.)"

/** A catalog widget's slug: lowercase words joined by dashes, nothing else. */
export const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/

/**
 * What a widget's build may ship besides its own `index.html`, the one page,
 * where the build writes its Content Security Policy (ADR 0016): scripts,
 * styles, fonts, raster images, data and text, none of which a browser opens
 * as a document that runs scripts. Anything else (HTML, SVG, the XML family,
 * a type no one listed) could be a page with no policy on the widgets'
 * origin (ADR 0030), so `check-widgets --sizes` and `release-check` refuse
 * it. A new type a widget needs is added here, with the maintainer's go.
 */
export const SHIPPED = /\.(?:m?js|css|json|map|woff2?|ttf|otf|png|jpe?g|gif|webp|avif|ico|wasm|md|txt|geojson)$/

/** The paths, relative to a widget's build, that are neither its index.html nor of a type it may ship. */
export const strayFiles = (paths) => paths.filter((p) => p !== "index.html" && !SHIPPED.test(p))
