#!/usr/bin/env node
// SLUGS="a b" node scripts/widgets/unreleased-branch.mjs [--carry <sha> --base <sha>]
//
// The writer of the "Unreleased widget changes" pull request (ADR 0026,
// decision 2), run on a checkout of main by
// .github/workflows/unreleased-widgets.yml's job that may push. It runs no
// package code: Node's built-ins, git, and ./dist.mjs, nothing installed
// (unreleased.test.mjs holds it to that).
//
// SLUGS are the widgets whose build differs from their release, as the
// read-only job found them. Each is checked against SLUG and against the
// folders of widgets/, and only two files of each change: the `version` in
// its package.json, raised a patch, and its CHANGELOG.md, which gets a new
// entry holding UNRELEASED_PLACEHOLDER. With them, the site's version
// (apps/www/package.json) is raised a patch: only that raise publishes
// (.github/workflows/publish.yml, ADR 0031), so the pull request is a
// publication.
//
// --carry <sha> is the pull request's branch while it is open, and --base
// its merge base with main. Of the branch, only two things are kept: for
// each widget it raises above main, its version and that version's
// changelog entry, as an agent may have rewritten them, and the site's
// version if it is above main's, put on main's files again. A widget main has released since is dropped. Anything else the
// branch changed since --base (another file, another field, an older entry)
// would be lost, so the run fails instead, and says what.
//
// Prints `<slug>@<version> new` or `<slug>@<version> carried` for each
// widget it raises, `site@<version> new` or `site@<version> carried` for the
// site's, then `dropped <slug>@<version>` for each raise of the
// branch that main has released since.

import { execFileSync } from "node:child_process"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { compareVersions, declaredVersions, SLUG, UNRELEASED_PLACEHOLDER } from "./dist.mjs"

const SEMVER = /^\d+\.\d+\.\d+$/
const MAX_ENTRY = 4000

/** The site's manifest: its version is the publication's (publish.yml). */
export const SITE_MANIFEST = "apps/www/package.json"

/** The site's version in a manifest's text; throws on anything but x.y.z. */
export function siteVersion(text, where) {
  let version
  try {
    version = JSON.parse(text ?? "null")?.version
  } catch {
    throw new Error(`${SITE_MANIFEST}${where}: not JSON`)
  }
  if (!SEMVER.test(version ?? "")) throw new Error(`${SITE_MANIFEST}${where}: version ${JSON.stringify(version)}`)
  return version
}

/**
 * The site's version the publication takes: the branch's when it is above
 * main's (an agent may have chosen a minor), else main's raised a patch.
 * `{ from, version, carried }`.
 */
export function siteRaise(mainText, branchText) {
  const from = siteVersion(mainText, "")
  if (branchText != null) {
    const kept = siteVersion(branchText, " on the branch")
    if (compareVersions(kept, from) > 0) return { from, version: kept, carried: true }
  }
  return { from, version: bumpPatch(from), carried: false }
}

/** The slugs in `text`, each a folder of `widgetsDir` with a package.json; throws on any other. */
export function parseSlugs(text, widgetsDir) {
  const slugs = (text ?? "").split(/\s+/).filter(Boolean)
  for (const slug of slugs) {
    if (!SLUG.test(slug) || !existsSync(join(widgetsDir, slug, "package.json"))) throw new Error(`not a catalog widget: ${JSON.stringify(slug)}`)
  }
  return [...new Set(slugs)].sort()
}

export function bumpPatch(version) {
  if (!SEMVER.test(version)) throw new Error(`not an x.y.z version: ${version}`)
  const [a, b, c] = version.split(".").map(Number)
  return `${a}.${b}.${c + 1}`
}

/** `pkg` with its one `"version": "<from>"` set to `to`; throws unless there is exactly one. */
export function setVersion(pkg, from, to) {
  const needle = `"version": "${from}"`
  const at = pkg.indexOf(needle)
  if (at < 0 || pkg.indexOf(needle, at + 1) >= 0) throw new Error(`package.json: not one "version": "${from}"`)
  return pkg.slice(0, at) + `"version": "${to}"` + pkg.slice(at + needle.length)
}

/**
 * `text` with its code blocks and HTML comments blanked, same length, so a
 * `## ` inside one is no heading: as check-widgets' changelogEntries reads it.
 */
export function maskChangelog(text) {
  return text.replace(/```[\s\S]*?```|<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, " "))
}

/** The offsets of the `## ` headings outside code blocks and comments, with their lines. */
function headings(text) {
  const out = []
  for (const m of maskChangelog(text).matchAll(/^## [^\n]*/gm)) out.push({ at: m.index, line: m[0] })
  return out
}

/** The `## <version>` entry of a changelog, heading and text, or null. */
export function changelogEntry(text, version) {
  const hs = headings(text)
  const i = hs.findIndex((h) => h.line === `## ${version}` || h.line.startsWith(`## ${version} `))
  if (i < 0) return null
  const end = i + 1 < hs.length ? hs[i + 1].at : text.length
  return `${text.slice(hs[i].at, end).trimEnd()}\n`
}

/** `text` with `entry` as its newest entry, before the first `## ` heading. */
export function insertEntry(text, entry) {
  const at = headings(text)[0]?.at ?? -1
  const body = `${entry.trimEnd()}\n\n`
  return at < 0 ? `${text.trimEnd()}\n\n${body}` : text.slice(0, at) + body + text.slice(at)
}

/** The entry a new raise gets, dated `date` (YYYY-MM-DD). */
export const placeholderEntry = (version, date) => `## ${version} (${date})\n\n${UNRELEASED_PLACEHOLDER}\n`

/**
 * What the branch carries: `{ slug: { version, entry } }`, for each widget
 * that `readBranchFile(path)` raises above `declared`. `readBranchFile`
 * returns a file's text on the branch, or null.
 */
export function carriedRaises(declared, readBranchFile) {
  const out = {}
  for (const [slug, mainVersion] of Object.entries(declared)) {
    const pkg = readBranchFile(`widgets/${slug}/package.json`)
    if (!pkg) continue
    let version
    try {
      version = JSON.parse(pkg).version
    } catch {
      throw new Error(`widgets/${slug}/package.json on the branch: not JSON`)
    }
    if (!SEMVER.test(version ?? "")) throw new Error(`widgets/${slug}/package.json on the branch: version ${JSON.stringify(version)}`)
    if (compareVersions(version, mainVersion) <= 0) continue
    const entry = changelogEntry(readBranchFile(`widgets/${slug}/CHANGELOG.md`) ?? "", version)
    if (!entry) throw new Error(`widgets/${slug}/CHANGELOG.md on the branch: no ${version} entry`)
    if (entry.length > MAX_ENTRY) throw new Error(`widgets/${slug}/CHANGELOG.md on the branch: the ${version} entry is over ${MAX_ENTRY} characters`)
    out[slug] = { version, entry }
  }
  return out
}

/**
 * What the branch changed since its merge base that the carry would lose:
 * `[path: why]`. `changed` are the paths that differ between the base and
 * the branch; `readBase` and `readBranch` read a file at either, or null.
 * Kept are only each raised widget's `version` and its new changelog entry.
 */
export function branchLosses({ changed, readBase, readBranch, carried }) {
  const out = []
  for (const path of changed) {
    if (path === SITE_MANIFEST) {
      const base = readBase(path)
      const branch = readBranch(path)
      let a, b
      try {
        a = JSON.parse(base)
        b = JSON.parse(branch)
      } catch {
        out.push(`${path}: not JSON, added or removed`)
        continue
      }
      if (!a || !b || typeof a !== "object" || typeof b !== "object") {
        out.push(`${path}: not JSON, added or removed`)
        continue
      }
      delete a.version
      delete b.version
      if (JSON.stringify(a) !== JSON.stringify(b)) out.push(`${path}: a field other than version changed`)
      continue
    }
    const m = /^widgets\/([a-z0-9]+(?:-[a-z0-9]+)*)\/(package\.json|CHANGELOG\.md)$/.exec(path)
    if (!m) {
      out.push(`${path}: not a widget's version or changelog`)
      continue
    }
    const [, slug, file] = m
    const base = readBase(path)
    const branch = readBranch(path)
    if (base === null || branch === null) {
      out.push(`${path}: added or removed`)
      continue
    }
    if (file === "package.json") {
      let a, b
      try {
        a = JSON.parse(base)
        b = JSON.parse(branch)
      } catch {
        out.push(`${path}: not JSON`)
        continue
      }
      delete a.version
      delete b.version
      if (JSON.stringify(a) !== JSON.stringify(b)) out.push(`${path}: a field other than version changed`)
    } else if (!carried[slug] || insertEntry(base, carried[slug].entry) !== branch) {
      out.push(`${path}: changed beyond the ${carried[slug]?.version ?? "raised"} entry`)
    }
  }
  return out
}

/**
 * Writes the raises into `widgetsDir` (a checkout of main): the carried ones
 * as they are, then a patch for each slug not carried. Returns `[{ slug, version }]`.
 */
export function writeRaises({ widgetsDir, slugs, carried, date }) {
  const declared = declaredVersions(widgetsDir)
  const raises = Object.entries(carried).map(([slug, { version, entry }]) => ({ slug, version, entry, carried: true }))
  for (const slug of slugs) {
    if (carried[slug]) continue
    const version = bumpPatch(declared[slug])
    raises.push({ slug, version, entry: placeholderEntry(version, date), carried: false })
  }
  for (const { slug, version, entry } of raises) {
    const pkgPath = join(widgetsDir, slug, "package.json")
    writeFileSync(pkgPath, setVersion(readFileSync(pkgPath, "utf8"), declared[slug], version))
    const logPath = join(widgetsDir, slug, "CHANGELOG.md")
    writeFileSync(logPath, insertEntry(readFileSync(logPath, "utf8"), entry))
  }
  return raises.map(({ slug, version, carried: kept }) => ({ slug, version, carried: kept })).sort((a, b) => a.slug.localeCompare(b.slug))
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const repoRoot = resolve(fileURLToPath(new URL("../..", import.meta.url)))
  const widgetsDir = join(repoRoot, "widgets")
  const arg = (name) => {
    const at = process.argv.indexOf(name)
    return at > 0 ? (process.argv[at + 1] ?? "") : null
  }
  const ref = arg("--carry")
  const base = arg("--base")
  for (const [name, value] of [["--carry", ref], ["--base", base]]) {
    if (value !== null && !/^[0-9a-f]{40}$/.test(value)) {
      console.error(`${name} takes a commit, as 40 hex characters`)
      process.exit(2)
    }
  }
  if ((ref === null) !== (base === null)) {
    console.error("--carry and --base go together")
    process.exit(2)
  }
  const slugs = parseSlugs(process.env.SLUGS, widgetsDir)
  const git = (...args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
  const readAt = (commit) => (path) => {
    try {
      return git("show", `${commit}:${path}`)
    } catch {
      return null
    }
  }
  const declared = declaredVersions(widgetsDir)
  const carried = ref ? carriedRaises(declared, readAt(ref)) : {}
  // The branch's raises main has released since, at that version or past it.
  const dropped = []
  const versionAt = (read, slug) => {
    try {
      return JSON.parse(read(`widgets/${slug}/package.json`) ?? "null")?.version ?? null
    } catch {
      return null
    }
  }
  if (ref) {
    for (const slug of Object.keys(declared)) {
      const raised = versionAt(readAt(ref), slug)
      if (raised && raised !== versionAt(readAt(base), slug) && !carried[slug]) dropped.push(`${slug}@${raised}`)
    }
    // A dropped raise's files are main's now: released, nothing of them to keep.
    const goneSlugs = new Set(dropped.map((d) => d.slice(0, d.indexOf("@"))))
    const changed = git("diff", "--name-only", base, ref)
      .split("\n")
      .filter(Boolean)
      .filter((path) => !goneSlugs.has(/^widgets\/([^/]+)\//.exec(path)?.[1]))
    const losses = branchLosses({ changed, readBase: readAt(base), readBranch: readAt(ref), carried })
    if (losses.length) {
      console.error("The pull request's branch has changes the daily run would drop. Move them to a pull request of their own, or merge or close it:")
      for (const l of losses) console.error(`  ${l}`)
      process.exit(1)
    }
  }
  const date = new Date().toISOString().slice(0, 10)
  const raises = writeRaises({ widgetsDir, slugs, carried, date })
  for (const { slug, version, carried: kept } of raises) console.log(`${slug}@${version} ${kept ? "carried" : "new"}`)
  if (raises.length) {
    const sitePath = join(repoRoot, SITE_MANIFEST)
    const text = readFileSync(sitePath, "utf8")
    const site = siteRaise(text, ref ? readAt(ref)(SITE_MANIFEST) : null)
    writeFileSync(sitePath, setVersion(text, site.from, site.version))
    console.log(`site@${site.version} ${site.carried ? "carried" : "new"}`)
  }
  for (const d of dropped) console.log(`dropped ${d}`)
}
