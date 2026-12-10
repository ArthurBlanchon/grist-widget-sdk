#!/usr/bin/env node
// node scripts/widgets/release-check.mjs <archive dir> <widgets-dist checkout> <widgets dir> <commit>
//
// What deploy-apps.yml's `release-widgets` job adds to widgets-dist, checked
// before it holds the write token's push (ADR 0028, decision 2). The archive
// comes from `release-build`, which runs merged code, so it is taken only if
// it holds:
//   - regular files and directories, no routing file (scripts/site/routing.mjs);
//   - <slug>/<x.y.z>/... for the version the commit declares for <slug>
//     (widgets/<slug>/package.json), which widgets-dist doesn't have yet,
//     with an index.html, and a release.json naming that slug, version and
//     commit; nothing in it but that index.html and the types a build ships
//     (dist.mjs's SHIPPED): any other page would carry no policy (ADR 0016);
//   - <slug>/demo/demo.grist and demo.json, for a widget whose version the
//     archive releases: a demo travels with its widget's release, never
//     alone;
//   - built from the tree its review read: the commit is the one that first
//     declares each version on main's first-parent line (the release pull
//     request's merge), or holds the same widgets/<slug> and RELEASE_TREE,
//     so a later push can't release that version from another tree (ADR
//     0030); a version left unreleased then stops every later run here,
//     until it is released, reverted or raised again. The commit's checkout needs its whole history.
// Prints the versions and demos it accepts, one per line. Node's built-ins,
// and dist.mjs, only (scripts/ci/credential-jobs.mjs); git is the runner's.

import { execFileSync } from "node:child_process"
import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { pathToFileURL } from "node:url"

import { declaredVersions, SLUG, strayFiles } from "./dist.mjs"

const ROUTING = new Set(["_headers", "_redirects", "_routes.json", "_worker.js", "functions"])
const VERSION_FILE = /^([a-z0-9][a-z0-9-]*)\/(\d+\.\d+\.\d+)\/[A-Za-z0-9._@+/-]+$/
const DEMO_FILE = /^([a-z0-9][a-z0-9-]*)\/demo\/demo\.(grist|json)$/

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

/** What a widget's release is built from besides its own directory: a change here after its merge changes what ships. */
export const RELEASE_TREE = [
  "widgets/_shared",
  "packages",
  "scripts/widgets",
  ".github/workflows/deploy-apps.yml",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  "package.json",
]

/** git over the checkout in `dir`, as the tree check reads it. */
export function gitReader(dir) {
  const git = (...args) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
  const quiet = (...args) => {
    try {
      return git(...args)
    } catch {
      return null
    }
  }
  return {
    shallow: () => git("rev-parse", "--is-shallow-repository").trim() !== "false",
    version: (rev, slug) => {
      try {
        return JSON.parse(quiet("show", `${rev}:widgets/${slug}/package.json`) ?? "null")?.version ?? null
      } catch {
        return null
      }
    },
    object: (rev, path) => quiet("rev-parse", "--verify", "-q", `${rev}:${path}`)?.trim() || null,
    touching: (rev, path) => git("rev-list", "--first-parent", rev, "--", path).split("\n").filter(Boolean),
  }
}

/**
 * The commit that first declares `slug@version` on `head`'s first-parent
 * line: going back from the newest commit that changed its package.json,
 * the oldest of those that still declare it. null when none does.
 */
export function firstDeclaring(git, head, slug, version) {
  let first = null
  for (const c of git.touching(head, `widgets/${slug}/package.json`)) {
    if (git.version(c, slug) !== version) break
    first = c
  }
  return first
}

/** Why `commit` may not release `slug@version`: it isn't the tree the release's review read. */
export function treeProblems(git, commit, slug, version) {
  const first = firstDeclaring(git, commit, slug, version)
  if (!first) return [`${slug}@${version}: no commit on main's first-parent line declares it`]
  if (first === commit) return []
  const changed = [`widgets/${slug}`, ...RELEASE_TREE].filter((p) => git.object(first, p) !== git.object(commit, p))
  if (!changed.length) return []
  return [`${slug}@${version}: first declared by ${first}, and ${changed.join(", ")} changed since; a release is built from the tree its review read: run that commit's own run again or, when it can't be, revert the version or raise it again in a new release pull request`]
}

/** `{ versions: ["slug@x.y.z"], demos: ["slug"], problems: [] }` for the archive in `archive`; with `git`, each version's tree checked too. */
export function checkRelease({ archive, dist, declared, commit, git }) {
  const problems = []
  const versions = new Set()
  const demos = new Set()
  for (const { path, kind } of walk(archive)) {
    const name = path.split("/").at(-1)
    if (kind === "other") problems.push(`${path}: neither a file nor a directory`)
    if (ROUTING.has(name)) problems.push(`${path}: a routing file`)
    if (name.startsWith(".")) problems.push(`${path}: a dotfile`)
    if (kind !== "file") continue
    const v = VERSION_FILE.exec(path)
    const d = DEMO_FILE.exec(path)
    if ((v && !SLUG.test(v[1])) || (d && !SLUG.test(d[1]))) {
      problems.push(`${path}: not a widget's slug`)
    } else if (v) {
      const [, slug, version] = v
      if (strayFiles([path.slice(slug.length + version.length + 2)]).length) problems.push(`${path}: not a type a widget's build ships (dist.mjs's SHIPPED): a page other than its index.html would carry no Content Security Policy (ADR 0016)`)
      if (declared[slug] !== version) problems.push(`${path}: the commit declares ${slug}@${declared[slug] ?? "nothing"}, not ${version}`)
      else versions.add(`${slug}@${version}`)
    } else if (d) {
      if (!(d[1] in declared)) problems.push(`${path}: ${d[1]} is not a declared widget`)
      else demos.add(d[1])
    } else {
      problems.push(`${path}: neither in a new version nor a demo document`)
    }
  }
  const releasing = new Set([...versions].map((sv) => sv.split("@")[0]))
  for (const slug of demos) {
    if (!releasing.has(slug)) problems.push(`${slug}/demo: ${slug} isn't released by this archive, and a demo travels only with its release`)
  }
  for (const sv of versions) {
    const [slug, version] = sv.split("@")
    // Released as dist.mjs's releasedVersions reads it: with its index.html.
    if (existsSync(join(dist, slug, version, "index.html"))) problems.push(`${slug}/${version}: released already, and a version is never rebuilt`)
    if (!existsSync(join(archive, slug, version, "index.html"))) problems.push(`${slug}/${version}: no index.html, so it wouldn't count as released`)
    const meta = join(archive, slug, version, "release.json")
    let release = null
    try {
      release = JSON.parse(readFileSync(meta, "utf8"))
    } catch {
      problems.push(`${slug}/${version}/release.json: missing or not JSON`)
      continue
    }
    if (release.slug !== slug || release.version !== version || release.commit !== commit) {
      problems.push(`${slug}/${version}/release.json: names ${release.slug}@${release.version} from ${release.commit}, not ${sv} from ${commit}`)
    }
  }
  if (git) {
    if (git.shallow()) problems.push("the commit's checkout is shallow: the tree check needs its whole history")
    else for (const sv of versions) problems.push(...treeProblems(git, commit, ...sv.split("@")))
  }
  return { versions: [...versions].sort(), demos: [...demos].sort(), problems }
}

function main() {
  const [archive, dist, widgets, commit] = process.argv.slice(2)
  if (!archive || !dist || !widgets || !/^[0-9a-f]{40}$/.test(commit ?? "")) {
    console.error("Usage: node scripts/widgets/release-check.mjs <archive dir> <widgets-dist checkout> <widgets dir> <commit sha>")
    process.exit(2)
  }
  const git = gitReader(dirname(resolve(widgets)))
  const result = checkRelease({ archive: resolve(archive), dist: resolve(dist), declared: declaredVersions(resolve(widgets)), commit, git })
  if (result.problems.length) {
    for (const p of result.problems) console.error(`::error::${p}`)
    process.exit(1)
  }
  for (const v of result.versions) console.log(v)
  for (const d of result.demos) console.log(`${d} demo`)
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) main()
