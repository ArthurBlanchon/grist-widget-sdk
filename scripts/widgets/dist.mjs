// The released widgets: the `widgets-dist` branch (ADR 0038). Each publication
// (publish.yml) writes there, from one build of all of them (build.mjs):
//
//   a/<name>-<hash>    the scripts, styles and fonts they share, each named by
//                      its content. Files are added, never changed or removed:
//                      a page opened before still finds its own
//   <slug>/v0/         the widget's newest version, in place of the one before:
//                      its page, its CHANGELOG.md, and release.json (slug,
//                      version, commit, released, this version's changelog
//                      entry as `changes`, the last version that `changed` it,
//                      the `columns` it maps, and the `files` of a/ it loads)
//   <slug>/versions.json    that version alone (versionsList)
//   <slug>/demo/       its demo document (demos.mjs)
//   <slug>/<x.y.z>/    a version from before the widgets shared the site's
//                      number, whole. Nothing is added there
//
// The site build (build-site.mjs) serves a/, each v0/ and each demo as they
// are. The address of a version from before leads to v0/, for each number of the
// widget's changelog.

import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

export const RELEASE_BRANCH = "widgets-dist"
/** A widget's one address, `/widgets/<slug>/v0/`: a name, which no version moves (ADR 0038). */
export const ADDRESS = "v0"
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

const directories = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory() && !e.name.startsWith(".")).map((e) => e.name) : [])

/**
 * `{ slug: { version, dir } }`: each widget's newest version in a checkout of
 * widgets-dist, and its folder there. One the first publication hasn't put at
 * v0/ yet is in the folder of its number. The build's archive is read so too,
 * for the approval brief: a name or a version it could write there is refused,
 * without repeating it.
 */
export function releasedWidgets(distDir) {
  const out = {}
  for (const slug of distDir ? directories(distDir) : []) {
    const has = (folder) => existsSync(join(distDir, slug, folder, "index.html"))
    const released = has(ADDRESS)
    const version = released
      ? JSON.parse(readFileSync(join(distDir, slug, ADDRESS, "release.json"), "utf8")).version
      : latestVersion(directories(join(distDir, slug)).filter((v) => SEMVER.test(v) && has(v)))
    if (!released && !version) continue
    if (!SLUG.test(slug)) throw new Error("a widget's folder isn't named by a slug (lowercase words joined by single hyphens)")
    if (!SEMVER.test(version)) throw new Error(`${slug}/${ADDRESS}/release.json: its version isn't x.y.z`)
    out[slug] = { version, dir: `${slug}/${released ? ADDRESS : version}` }
  }
  return out
}

/** Changesets' whole entry for a widget that only follows the common number. */
export const UNCHANGED = "No changes in this release."

/** The newest version whose entry in a CHANGELOG.md says something of its widget. */
export const lastChange = (changelog) => changelog.split(/^## /m).slice(1).find((entry) => !entry.includes(UNCHANGED))?.split(/\s/)[0]

/**
 * `<slug>/versions.json`, beside a widget's address: what it reads, saved in a
 * document or opened outside Grist, to know the newest version. In widgets-dist
 * too, so that a copy an organisation hosts tells its documents of a release.
 * `changed` (lastChange): a saved copy that has it isn't told of the version.
 */
export const versionsList = ({ version, released, changed }) => `${JSON.stringify([{ version, publishedAt: released, path: `${ADDRESS}/`, changed }], null, 2)}\n`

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
