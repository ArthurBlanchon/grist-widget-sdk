#!/usr/bin/env node
// node scripts/widgets/release.mjs <widgets-dist checkout>
//
// Releases the widgets into the checkout (dist.mjs says what it holds), from
// one build of all of them: each in place of its version before, and the files
// they share beside those already there. Prints one `<slug>@<version>` per
// line; nothing, and changes nothing, when the checkout has every version
// declared (a publication run again). The SDK must be built first.

import { execFileSync } from "node:child_process"
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { buildWidgets } from "./build.mjs"
import { catalogEntry, gristColumns } from "./catalog.mjs"
import { changelogEntries, checkChangelog, WIDGETS_DIR } from "./check-widgets.mjs"
import { ADDRESS, declaredVersions, lastChange, releasedWidgets, versionsList } from "./dist.mjs"

/** Adds what `built` holds of a/ to `dist`'s. Named by its content, a file already there is the same one, or something is wrong. */
export function addShared(built, dist) {
  mkdirSync(join(dist, "a"), { recursive: true })
  for (const name of readdirSync(join(built, "a"))) {
    const [from, to] = [join(built, "a", name), join(dist, "a", name)]
    if (!existsSync(to)) copyFileSync(from, to)
    else if (!readFileSync(from).equals(readFileSync(to))) throw new Error(`a/${name}: released with another content, and a page may still load it`)
  }
}

async function main(distDir) {
  const declared = Object.entries(declaredVersions(WIDGETS_DIR))
  const released = releasedWidgets(distDir)
  if (declared.every(([slug, version]) => released[slug]?.version === version)) return
  // Its words are published with it: refused without them here too, not only in the pull request's CI.
  const problems = declared.flatMap(([slug, version]) => checkChangelog(join(WIDGETS_DIR, slug), version).map((p) => `${slug}@${version}: ${p}`))
  if (problems.length) throw new Error(problems.join("\n"))

  const built = mkdtempSync(join(tmpdir(), "grist-widgets-"))
  const files = await buildWidgets({ outDir: built })
  addShared(built, distDir)
  const commit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: dirname(fileURLToPath(import.meta.url)), encoding: "utf8" }).trim()
  for (const [slug, version] of declared) {
    const out = join(distDir, slug, ADDRESS)
    rmSync(out, { recursive: true, force: true })
    cpSync(join(built, slug, ADDRESS), out, { recursive: true })
    // The changelog travels with the widget, and this version's entry in
    // release.json. So do its columns: Grist's widget list gives them, and the
    // spec moves on before the next release.
    const changelog = join(WIDGETS_DIR, slug, "CHANGELOG.md")
    const text = readFileSync(changelog, "utf8")
    const changes = changelogEntries(text).find(([v]) => v === version)[1]
    const columns = gristColumns(catalogEntry(slug).columns)
    const release = { slug, version, commit, released: new Date().toISOString(), changes, changed: lastChange(text), changelog: "CHANGELOG.md", columns, files: files[slug] }
    copyFileSync(changelog, join(out, "CHANGELOG.md"))
    writeFileSync(join(out, "release.json"), `${JSON.stringify(release, null, 2)}\n`)
    writeFileSync(join(distDir, slug, "versions.json"), versionsList(release))
    // Stdout carries only these lines, which the publication reads.
    console.log(`${slug}@${version}`)
  }
  rmSync(built, { recursive: true })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) {
    console.error("Usage: node scripts/widgets/release.mjs <widgets-dist checkout>")
    process.exit(2)
  }
  await main(resolve(process.argv[2]))
}
