#!/usr/bin/env node
// node scripts/widgets/release-check.mjs <archive dir> <widgets-dist checkout> <commit's checkout> <commit>
//
// What publish.yml's `publish` job writes in widgets-dist, checked
// before it holds the write token's push (ADR 0028, decision 2). The archive
// comes from publish.yml's `build` job, which runs merged code, so it is taken only if
// it holds:
//   - regular files and directories, no routing file (scripts/site/routing.mjs);
//   - <slug>/v0/ for every widget the commit declares, whole, since it takes
//     the place of the one there: its index.html, the only page, and a
//     release.json naming that slug, the site's version, above the one
//     there, the commit, and the files of a/ it loads, all there;
//   - a/<file>, what they share: none that widgets-dist has with another
//     content, which a page opened before may still load;
//   - <slug>/versions.json, which names that version alone, and the last one
//     that changed the widget, as the commit's CHANGELOG.md has it: a copy
//     saved in a document is told of nothing else;
//   - <slug>/demo/demo.grist and demo.json;
//   - besides those pages, only the types a build ships (dist.mjs's SHIPPED):
//     any other page would carry no policy (ADR 0016).
// That the commit's tree is the one its review read is publication-check.mjs's
// to say: every widget has the site's version, which it reads.
// Prints the versions and demos it accepts, one per line. Node's built-ins,
// and dist.mjs, only (scripts/ci/credential-jobs.mjs).

import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"

import { ADDRESS, compareVersions, declaredVersions, lastChange, releasedWidgets, SLUG, strayFiles, versionsList } from "./dist.mjs"

const ROUTING = new Set(["_headers", "_redirects", "_routes.json", "_worker.js", "functions"])
const NAME = "[A-Za-z0-9._@+-]+"
const SHARED_FILE = new RegExp(`^a/${NAME}$`)
const WIDGET_FILE = new RegExp(`^([^/]+)/${ADDRESS}/(${NAME}(?:/${NAME})*)$`)
const DEMO_FILE = /^([^/]+)\/demo\/demo\.(?:grist|json)$/
const LIST_FILE = /^([^/]+)\/versions\.json$/

/** Every entry under `dir`, as relative paths, with its kind. */
function walk(dir, rel = "", out = []) {
  for (const name of readdirSync(join(dir, rel))) {
    const path = rel ? `${rel}/${name}` : name
    const stat = lstatSync(join(dir, path))
    out.push({ path, kind: stat.isFile() ? "file" : stat.isDirectory() ? "dir" : "other" })
    if (stat.isDirectory()) walk(dir, path, out)
  }
  return out
}

/** `{ accepted: ["slug@x.y.z", "slug demo"], problems: [] }` for the archive in `archive`, whose commit declares the widgets' versions `declared` and the site's, `site`, and whose changelogs say what `changed` each. */
export function checkRelease({ archive, dist, declared, changed, site, commit }) {
  const problems = []
  const demos = []
  for (const { path, kind } of walk(archive)) {
    const name = path.split("/").at(-1)
    if (kind === "other") problems.push(`${path}: neither a file nor a directory`)
    if (ROUTING.has(name)) problems.push(`${path}: a routing file`)
    if (name.startsWith(".")) problems.push(`${path}: a dotfile`)
    if (kind !== "file") continue
    const [, slug, file] = WIDGET_FILE.exec(path) ?? DEMO_FILE.exec(path) ?? LIST_FILE.exec(path) ?? []
    if (slug && !(SLUG.test(slug) && Object.hasOwn(declared, slug))) problems.push(`${path}: ${slug} is not a declared widget`)
    else if (file) {
      if (strayFiles([file]).length) problems.push(`${path}: not a type a widget's build ships (dist.mjs's SHIPPED): a page other than its index.html would carry no Content Security Policy (ADR 0016)`)
    } else if (slug) {
      // Its versions.json is read below.
      if (DEMO_FILE.test(path)) demos.push(slug)
    } else if (!SHARED_FILE.test(path)) problems.push(`${path}: neither a widget's, nor shared, nor a demo document`)
    else if (strayFiles([path]).length) problems.push(`${path}: not a type a widget's build ships (dist.mjs's SHIPPED)`)
    else if (existsSync(join(dist, path)) && !readFileSync(join(dist, path)).equals(readFileSync(join(archive, path)))) {
      problems.push(`${path}: widgets-dist has it with another content, and a page may still load it`)
    }
  }
  const released = releasedWidgets(dist)
  for (const [slug, version] of Object.entries(declared)) {
    const folder = `${slug}/${ADDRESS}`
    if (version !== site) problems.push(`${slug}: the commit declares ${version}, and the site ${site}: one number for both (ADR 0038)`)
    if (released[slug] && compareVersions(version, released[slug].version) <= 0) problems.push(`${folder}: widgets-dist has ${released[slug].version} already, and a version is never built again`)
    if (!existsSync(join(archive, folder, "index.html"))) problems.push(`${folder}: no index.html: every widget is released, whole`)
    let release = {}
    try {
      release = JSON.parse(readFileSync(join(archive, folder, "release.json"), "utf8"))
    } catch {
      problems.push(`${folder}/release.json: missing or not JSON`)
      continue
    }
    if (release.slug !== slug || release.version !== version || release.commit !== commit) {
      problems.push(`${folder}/release.json: names ${release.slug}@${release.version} from ${release.commit}, not ${slug}@${version} from ${commit}`)
    }
    if (!changed[slug] || release.changed !== changed[slug]) problems.push(`${folder}/release.json: last changed in ${release.changed}, and its CHANGELOG.md says ${changed[slug]}`)
    const list = join(archive, slug, "versions.json")
    if (!existsSync(list) || readFileSync(list, "utf8") !== versionsList(release)) problems.push(`${slug}/versions.json: missing, or it doesn't name ${version} alone`)
    const missing = (release.files ?? []).filter((file) => ![archive, dist].some((dir) => existsSync(join(dir, file))))
    if (missing.length || !release.files?.length) problems.push(`${folder}: loads ${missing.join(", ") || "nothing it names"}, which neither the archive nor widgets-dist holds`)
  }
  const accepted = [...Object.entries(declared).map(([slug, version]) => `${slug}@${version}`), ...[...new Set(demos)].map((slug) => `${slug} demo`)]
  return { accepted: accepted.sort(), problems }
}

function main() {
  const [archive, dist, checkout, commit] = process.argv.slice(2)
  if (!archive || !dist || !checkout || !/^[0-9a-f]{40}$/.test(commit ?? "")) {
    console.error("Usage: node scripts/widgets/release-check.mjs <archive dir> <widgets-dist checkout> <commit's checkout> <commit sha>")
    process.exit(2)
  }
  const declared = declaredVersions(join(resolve(checkout), "widgets"))
  const changed = Object.fromEntries(Object.keys(declared).map((slug) => [slug, lastChange(readFileSync(join(resolve(checkout), "widgets", slug, "CHANGELOG.md"), "utf8"))]))
  const { version: site } = JSON.parse(readFileSync(join(resolve(checkout), "apps/www/package.json"), "utf8"))
  const { accepted, problems } = checkRelease({ archive: resolve(archive), dist: resolve(dist), declared, changed, site, commit })
  if (problems.length) {
    for (const p of problems) console.error(`::error::${p.replace(/[\r\n]/g, " ")}`)
    process.exit(1)
  }
  for (const line of accepted) console.log(line)
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main()
