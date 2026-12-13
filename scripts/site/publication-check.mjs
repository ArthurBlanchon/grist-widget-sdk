#!/usr/bin/env node
// node scripts/site/publication-check.mjs <site archive dir> <commit checkout> <commit>
//
// What publish.yml's `publish` job pushes to the `site` branch, checked
// before it holds the deploy key (ADR 0031, decision 1; ADR 0028, decision
// 2). The archive comes from `build`, which runs merged code, so it is
// taken only if:
//   - it holds `docs/` (github.io, which GitHub Pages serves from that
//     folder) and `root/` (gristwidgets.com, which the production
//     Cloudflare project serves as its output), and nothing else, so the
//     branch's root holds no `functions/` or other file a host reads;
//   - neither folder's `_headers` asks not to be indexed (`X-Robots-Tag`:
//     a build without SITE_TARGET=production is dev's, scripts/site/targets.mjs);
//   - every entry is a regular file or a directory, each folder has an
//     `index.html`, and the only routing file is each folder's own
//     `_headers` (scripts/site/routing.mjs's names, at any depth, refused);
//   - it is built from the tree the publication's review read: the commit
//     is the one that raises the site's version (`apps/www/package.json`)
//     on main's first-parent line, or holds the same tree, so a later push
//     can't publish under that version from another tree (#208's check, for
//     the site).
// Prints the site's version. Node's built-ins only
// (scripts/ci/credential-jobs.mjs); git is the runner's.

import { execFileSync } from "node:child_process"
import { existsSync, lstatSync, readFileSync, readdirSync } from "node:fs"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"

export const SITE_FOLDERS = ["docs", "root"]
const ROUTING_NAMES = ["_headers", "_redirects", "_routes.json", "_worker.js"]
const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/
export const SITE_MANIFEST = "apps/www/package.json"

/** Why the archive in `dir` isn't a site the branch may hold: empty when it is one. */
export function archiveProblems(dir) {
  const problems = []
  const top = readdirSync(dir).sort()
  if (top.join(",") !== SITE_FOLDERS.join(",")) problems.push(`the archive holds ${top.join(", ") || "nothing"}: expected ${SITE_FOLDERS.join(" and ")} only`)
  const walk = (rel) => {
    for (const name of readdirSync(join(dir, rel))) {
      const path = `${rel}/${name}`
      const stat = lstatSync(join(dir, path))
      if (!stat.isFile() && !stat.isDirectory()) {
        problems.push(`${path}: not a regular file or a directory`)
        continue
      }
      const ownHeaders = name === "_headers" && SITE_FOLDERS.includes(rel)
      if (ROUTING_NAMES.includes(name) && !ownHeaders) problems.push(`${path}: a routing file only the build's own _headers may be`)
      if (ownHeaders && stat.isFile() && /x-robots-tag/i.test(readFileSync(join(dir, path), "utf8"))) {
        problems.push(`${path}: asks not to be indexed, a dev build (SITE_TARGET=production builds a publication)`)
      }
      if (name === "functions" && SITE_FOLDERS.includes(rel)) problems.push(`${path}: a functions/ directory a host would compile`)
      if (stat.isDirectory()) walk(path)
    }
  }
  for (const folder of SITE_FOLDERS) {
    const path = join(dir, folder)
    if (!existsSync(path)) continue
    if (!lstatSync(path).isDirectory()) {
      problems.push(`${folder}: not a directory`)
      continue
    }
    if (!existsSync(join(path, "index.html"))) problems.push(`${folder}/index.html: missing`)
    walk(folder)
  }
  return problems
}

/** Whether x.y.z `a` is above `b`. */
export function isAbove(a, b) {
  const [x, y] = [a, b].map((v) => v.split(".").map(Number))
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]
  return false
}

/** git over the checkout in `dir`. */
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
    version: (rev) => {
      try {
        return JSON.parse(quiet("show", `${rev}:${SITE_MANIFEST}`) ?? "null")?.version ?? null
      } catch {
        return null
      }
    },
    tree: (rev) => quiet("rev-parse", "--verify", "-q", `${rev}^{tree}`)?.trim() || null,
    touching: (rev) => git("rev-list", "--first-parent", rev, "--", SITE_MANIFEST).split("\n").filter(Boolean),
  }
}

/**
 * `{ version, problems }`: the site's version at `commit`, and why `commit`
 * may not publish it. The commit that first declares that version on the
 * first-parent line must be `commit`, or hold the same tree.
 */
export function publicationProblems(git, commit) {
  const version = git.version(commit)
  if (!version || !SEMVER.test(version)) return { version, problems: [`${SITE_MANIFEST}: no x.y.z version at ${commit}`] }
  let first = null
  let before = null
  for (const c of git.touching(commit)) {
    if (git.version(c) !== version) {
      before = git.version(c)
      break
    }
    first = c
  }
  if (!first) return { version, problems: [`site ${version}: no commit on main's first-parent line declares it`] }
  // A refused publication is reverted: the revert lowers the version, and
  // publishes nothing (publish.yml's plan doesn't start; this refuses it).
  if (before && SEMVER.test(before) && !isAbove(version, before)) {
    return {
      version,
      problems: [`site ${version}: not above the version declared before it (${before}); a lowered version publishes nothing: raise it in a new publication pull request`],
    }
  }
  if (first === commit || git.tree(first) === git.tree(commit)) return { version, problems: [] }
  return {
    version,
    problems: [`site ${version}: first declared by ${first}, and the tree changed since; a publication is built from the tree its review read: run that commit's own run again, or raise the site's version in a new publication pull request`],
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [archive, checkout, commit] = process.argv.slice(2)
  if (!archive || !checkout || !commit) {
    console.error("usage: publication-check.mjs <site archive dir> <commit checkout> <commit>")
    process.exit(2)
  }
  const git = gitReader(resolve(checkout))
  if (git.shallow()) {
    console.error("::error::the commit's checkout is shallow: the publication check needs its whole history")
    process.exit(1)
  }
  const { version, problems } = publicationProblems(git, commit)
  problems.push(...archiveProblems(resolve(archive)))
  if (problems.length) {
    for (const p of problems) console.error(`::error::${p.replace(/[\r\n]/g, " ")}`)
    process.exit(1)
  }
  console.log(version)
}
