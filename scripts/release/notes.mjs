#!/usr/bin/env node
// The release notes, written by a job that holds no credential (ADR 0028,
// decision 2), and the release pull request's body, written in the session:
//
//   node scripts/release/notes.mjs date           today's date on each widget's new entry (`pnpm run version-packages`)
//   node scripts/release/notes.mjs version-pr     the release pull request's body, after `pnpm run version-packages`
//   node scripts/release/notes.mjs release <dir>  the GitHub Release's notes for <dir>'s version
//
// They read each package's package.json and CHANGELOG.md, and a widget's
// `saved:` in its SPEC.md. Node's built-ins only.

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { lastChanged, PUBLISHED } from "./release-plan.mjs"

/** A GitHub pull request or release body holds at most 65536 characters. */
export const MAX_BODY = 60000

/** The body of `version`'s section in a CHANGELOG.md, `## <version>` or `## <version> (<date>)`, or null. */
export function changelogSection(changelog, version) {
  const lines = changelog.split("\n")
  const start = lines.findIndex((l) => l.startsWith("## ") && l.split(/\s+/)[1] === version)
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

/** A widget's changelog with `day` on its newest entry, which the catalog and Grist's gallery show: Changesets writes none. */
export const dated = (changelog, day) => changelog.replace(/^## .*$/m, (heading) => (heading.includes("(") ? heading : `${heading} (${day})`))

/** The release pull request's body, from the `{ dir, name, version, changelog, saved }` of the site, the packages and the widgets, which share one version. */
export function versionPrBody(all) {
  const [{ version }] = all
  const changed = all.filter((p) => lastChanged([p.changelog]) === version)
  const unchanged = (saved) => all.filter((p) => !changed.includes(p) && Boolean(p.saved) === saved).map((p) => p.name.replace("@grist-widgets/", "")).join(", ")
  return cap(
    [
      `This pull request gives the site, the packages and the widgets the version ${version}, from the changesets on \`main\`. Merging it publishes nothing: once \`main\`'s \`ci\` is green on the merge, the agent launches \`release.yml\`, then \`publish.yml\`, at that commit. The first ends by itself when npm has every change of the SDK and the CLI; the maintainer approves each run that asks for it, after reading its approval brief (docs/operations/releasing.md).`,
      "",
      `# ${version}`,
      "",
      ...changed.map((p) => `## ${p.name}\n\n${changelogSection(p.changelog, version)}\n`),
      [
        unchanged(false) && `Unchanged: ${unchanged(false)}.`,
        unchanged(true) && `Unchanged, and a document that holds one isn't told of ${version}: ${unchanged(true)}. A fix that reaches one, a security one above all, needs its changeset to name it.`,
      ].filter(Boolean).join("\n\n") || "Unchanged: none.",
    ].join("\n"),
  )
}

function read(root, dir) {
  const { name, version } = JSON.parse(readFileSync(path.join(root, dir, "package.json"), "utf8"))
  const spec = path.join(root, dir, "SPEC.md")
  return { dir, name, version, changelog: readFileSync(path.join(root, dir, "CHANGELOG.md"), "utf8"), saved: existsSync(spec) && /^saved:/m.test(readFileSync(spec, "utf8")) }
}

function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
  const [what, dir] = process.argv.slice(2)
  const widgets = readdirSync(path.join(root, "widgets")).map((slug) => `widgets/${slug}`).filter((d) => existsSync(path.join(root, d, "CHANGELOG.md")))
  if (what === "date") {
    const day = new Date().toISOString().slice(0, 10)
    for (const d of widgets) {
      const file = path.join(root, d, "CHANGELOG.md")
      writeFileSync(file, dated(readFileSync(file, "utf8"), day))
    }
  } else if (what === "version-pr") {
    process.stdout.write(`${versionPrBody(["apps/www", ...PUBLISHED, ...widgets].map((d) => read(root, d)))}\n`)
  } else if (what === "release" && PUBLISHED.includes(dir)) {
    const { version, changelog } = read(root, dir)
    process.stdout.write(`${cap(changelogSection(changelog, version) ?? "")}\n`)
  } else {
    console.error(`Usage: node scripts/release/notes.mjs date | version-pr | release <${PUBLISHED.join("|")}>`)
    process.exit(2)
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
