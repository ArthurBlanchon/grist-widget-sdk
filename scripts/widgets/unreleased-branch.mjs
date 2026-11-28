#!/usr/bin/env node
// SLUGS="a b" node scripts/widgets/unreleased-branch.mjs [--carry <git ref>]
//
// The writer of the "Unreleased widget changes" pull request (ADR 0026,
// decision 2), run on a checkout of main by
// .github/workflows/unreleased-widgets.yml's job that may push. It runs no
// package code: Node's built-ins, git, and ./dist.mjs, nothing installed
// (dist.test.mjs holds it to that).
//
// SLUGS are the widgets whose build differs from their release, as the
// read-only job found them. Each is checked against SLUG and against the
// folders of widgets/, and only two files of each change: the `version` in
// its package.json, raised a patch, and its CHANGELOG.md, which gets a new
// entry holding UNRELEASED_PLACEHOLDER.
//
// --carry <ref> is the pull request's branch while it is open. What is on it
// stays: for each widget it raises above main, its version and that
// version's changelog entry, as an agent may have rewritten them, are put on
// main's files again. A widget main has released since is dropped. Nothing
// else is read from the branch.
//
// Prints `<slug>@<version>` for each widget it raised, carried or new.

import { execFileSync } from "node:child_process"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { compareVersions, declaredVersions, SLUG, UNRELEASED_PLACEHOLDER } from "./dist.mjs"

const SEMVER = /^\d+\.\d+\.\d+$/
const MAX_ENTRY = 4000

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

/** The `## <version>` entry of a changelog, heading and text, or null. */
export function changelogEntry(text, version) {
  const lines = text.split("\n")
  const start = lines.findIndex((l) => l.startsWith(`## ${version} `) || l === `## ${version}`)
  if (start < 0) return null
  let end = lines.findIndex((l, i) => i > start && l.startsWith("## "))
  if (end < 0) end = lines.length
  return `${lines.slice(start, end).join("\n").trimEnd()}\n`
}

/** `text` with `entry` as its newest entry, before the first `## `. */
export function insertEntry(text, entry) {
  const at = text.search(/^## /m)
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
 * Writes the raises into `widgetsDir` (a checkout of main): the carried ones
 * as they are, then a patch for each slug not carried. Returns `[{ slug, version }]`.
 */
export function writeRaises({ widgetsDir, slugs, carried, date }) {
  const declared = declaredVersions(widgetsDir)
  const raises = Object.entries(carried).map(([slug, { version, entry }]) => ({ slug, version, entry }))
  for (const slug of slugs) {
    if (carried[slug]) continue
    const version = bumpPatch(declared[slug])
    raises.push({ slug, version, entry: placeholderEntry(version, date) })
  }
  for (const { slug, version, entry } of raises) {
    const pkgPath = join(widgetsDir, slug, "package.json")
    writeFileSync(pkgPath, setVersion(readFileSync(pkgPath, "utf8"), declared[slug], version))
    const logPath = join(widgetsDir, slug, "CHANGELOG.md")
    writeFileSync(logPath, insertEntry(readFileSync(logPath, "utf8"), entry))
  }
  return raises.map(({ slug, version }) => ({ slug, version })).sort((a, b) => a.slug.localeCompare(b.slug))
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const repoRoot = resolve(fileURLToPath(new URL("../..", import.meta.url)))
  const widgetsDir = join(repoRoot, "widgets")
  const at = process.argv.indexOf("--carry")
  const ref = at > 0 ? process.argv[at + 1] : null
  if (ref !== null && !/^[0-9a-f]{40}$/.test(ref ?? "")) {
    console.error("--carry takes the branch's commit, as 40 hex characters")
    process.exit(2)
  }
  const slugs = parseSlugs(process.env.SLUGS, widgetsDir)
  const readBranchFile = (path) => {
    try {
      return execFileSync("git", ["show", `${ref}:${path}`], { cwd: repoRoot, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
    } catch {
      return null
    }
  }
  const carried = ref ? carriedRaises(declaredVersions(widgetsDir), readBranchFile) : {}
  const date = new Date().toISOString().slice(0, 10)
  for (const { slug, version } of writeRaises({ widgetsDir, slugs, carried, date })) console.log(`${slug}@${version}`)
}
