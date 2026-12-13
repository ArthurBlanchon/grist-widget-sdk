#!/usr/bin/env node
// The release notes, written by a job that holds no credential (ADR 0028,
// decision 2), and the release pull request's body, written in the session:
//
//   node scripts/release/notes.mjs version-pr     the release pull request's body, after `pnpm run version-packages`
//   node scripts/release/notes.mjs release <dir>  the GitHub Release's notes for <dir>'s version
//
// Both read the published packages' package.json and CHANGELOG.md. Node's
// built-ins only.

import { readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { PUBLISHED } from "./release-plan.mjs"

/** A GitHub pull request or release body holds at most 65536 characters. */
export const MAX_BODY = 60000

/** The body of `version`'s `## <version>` section in a changesets CHANGELOG.md, or null. */
export function changelogSection(changelog, version) {
  const lines = changelog.split("\n")
  const start = lines.findIndex((l) => l.trim() === `## ${version}`)
  if (start === -1) return null
  let end = lines.findIndex((l, i) => i > start && /^## /.test(l))
  if (end === -1) end = lines.length
  return lines.slice(start + 1, end).join("\n").trim()
}

/** Cut `text` to `max` characters, saying so. */
export function cap(text, max = MAX_BODY) {
  if (text.length <= max) return text
  return `${text.slice(0, max)}\n\n…cut here: the full entries are in each package's CHANGELOG.md.`
}

/** The release pull request's body, from each package's name, version and changelog. */
export function versionPrBody(packages) {
  const sections = packages.map(({ name, version, changelog }) => `## ${name}@${version}\n\n${changelogSection(changelog, version) ?? "No entry."}`)
  return cap(
    [
      "This pull request versions the packages from the changesets on `main`. Merging it publishes nothing: once `main`'s `ci` is green on the merge, the agent launches `.github/workflows/release.yml` at that commit, the maintainer approves its `npm` environment after reading the run's approval brief, and nothing else merges into `main` until it ran (docs/operations/releasing.md).",
      "",
      "# Releases",
      "",
      sections.join("\n\n"),
    ].join("\n"),
  )
}

function read(root, dir) {
  const { name, version } = JSON.parse(readFileSync(path.join(root, dir, "package.json"), "utf8"))
  return { name, version, changelog: readFileSync(path.join(root, dir, "CHANGELOG.md"), "utf8") }
}

function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
  const [what, dir] = process.argv.slice(2)
  if (what === "version-pr") {
    process.stdout.write(`${versionPrBody(PUBLISHED.map((d) => read(root, d)))}\n`)
  } else if (what === "release" && PUBLISHED.includes(dir)) {
    const { version, changelog } = read(root, dir)
    process.stdout.write(`${cap(changelogSection(changelog, version) ?? "")}\n`)
  } else {
    console.error(`Usage: node scripts/release/notes.mjs version-pr | release <${PUBLISHED.join("|")}>`)
    process.exit(2)
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
