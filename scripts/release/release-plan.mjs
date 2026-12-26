#!/usr/bin/env node
// What the commit the maintainer released asks of release.yml (ADR 0034):
// `publish` when npm lacks what the last change of a published package made
// (its version, or a later one), no changeset is pending, and this commit is
// the one that raises the version (its first parent declares another), so what
// publishes is the tree the release review read. The packages share their
// number with the site and the widgets (ADR 0038): a version that changed
// neither has nothing for npm, and the run ends green, as does a dry dispatch.
// A version npm lacks but not raised by this commit, or with changesets
// pending, fails the plan: the dispatch named the wrong commit.
//
// Usage: node scripts/release/release-plan.mjs   (writes to $GITHUB_OUTPUT when set)

import { execFileSync } from "node:child_process"
import { appendFileSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { isAbove } from "../site/publication-check.mjs"

/** The packages the release publishes. */
export const PUBLISHED = ["packages/core", "packages/create-grist-widget"]

/** The pending changesets: every `.changeset/*.md` but its README. */
export function pendingChangesets(files) {
  return files.filter((f) => f.endsWith(".md") && f.toLowerCase() !== "readme.md")
}

/**
 * The newest version that changed one of the packages these CHANGELOG.md are
 * of, or null. Changesets titles what changed ("### Patch Changes"); a version
 * that only follows the common number has a sentence, and no title. The two
 * published packages go together: npm needs this one of each, or a later one.
 */
export function lastChanged(changelogs) {
  const changed = changelogs.flatMap((text) => text.split(/^## /m).slice(1).find((entry) => /^### /m.test(entry))?.split(/\s/)[0] ?? [])
  return changed.reduce((a, b) => (a && isAbove(a, b) ? a : b), null)
}

/**
 * `{ publish, unpublished }` from the pending changesets and, for
 * each published package, whether npm has its last change and the version
 * its package.json held at this commit's first parent.
 */
export function releasePlan({ changesets, packages }) {
  const left = packages.filter((p) => !p.private && !p.onNpm)
  const unpublished = left.map((p) => `${p.name}@${p.version}`)
  const raisedHere = left.every((p) => p.parentVersion !== p.version)
  return { publish: left.length > 0 && changesets.length === 0 && raisedHere, unpublished }
}

/**
 * What the run does with `plan`: `{ ok, message }`. Something to publish,
 * or nothing at all (a dry run), is ok; a version left unpublished that
 * this commit can't publish means the launch named the wrong commit.
 */
export function verdict(plan, changesets) {
  if (plan.publish) return { ok: true, message: `publishing ${plan.unpublished.join(", ")}` }
  if (!plan.unpublished.length) return { ok: true, message: "npm has every change of the packages: nothing to publish" }
  const why = changesets.length ? "changesets are pending" : "this commit isn't the one that raised the version"
  return {
    ok: false,
    message: `${plan.unpublished.join(", ")} not on npm, but ${why}: launch release.yml at the commit of the release pull request's merge (docs/operations/releasing.md).`,
  }
}

/** The version `dir`'s package.json held at this commit's first parent; null if it had none there. */
function parentVersion(root, dir) {
  // Fails on a checkout without the parent (fetch-depth 1): no plan then, rather than a publish from the wrong commit.
  execFileSync("git", ["-C", root, "rev-parse", "--verify", "-q", "HEAD^1"], { stdio: "ignore" })
  try {
    const text = execFileSync("git", ["-C", root, "show", `HEAD^1:${dir}/package.json`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
    return JSON.parse(text).version ?? null
  } catch {
    return null
  }
}

/** Whether a failed `npm view` means "not on npm" (a 404); anything else is an error. */
export function isNotFound(stderr) {
  return /\bE404\b|404 Not Found/.test(String(stderr))
}

/** Whether the npm registry has `name` at `version`, or later. */
function onNpm(name, version) {
  try {
    const out = execFileSync("npm", ["view", `${name}@>=${version}`, "version", "--json"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })
    return out.trim().length > 0
  } catch (err) {
    // E404: the package or the version doesn't exist. Anything else (the
    // registry down) must not look like "unpublished" and start a publish.
    if (isNotFound(err.stderr ?? err.message)) return false
    throw err
  }
}

function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
  const changesets = pendingChangesets(readdirSync(path.join(root, ".changeset")))
  const changed = lastChanged(PUBLISHED.map((dir) => readFileSync(path.join(root, dir, "CHANGELOG.md"), "utf8")))
  const packages = PUBLISHED.map((dir) => {
    const manifest = JSON.parse(readFileSync(path.join(root, dir, "package.json"), "utf8"))
    const { name, version } = manifest
    // A package made private is never on npm: it never asks for a publish.
    return manifest.private ? { name, version, private: true, onNpm: false } : { name, version, onNpm: onNpm(name, changed), parentVersion: parentVersion(root, dir) }
  })
  const plan = releasePlan({ changesets, packages })
  console.log(`changesets pending: ${changesets.length}`)
  console.log(`last change of the packages: ${changed}${plan.unpublished.length ? `, not on npm yet: ${plan.unpublished.join(", ")}` : ", on npm"}`)
  const { ok, message } = verdict(plan, changesets)
  console.log(ok ? message : `::error::${message}`)
  if (!ok) process.exit(1)
  console.log(`publish=${plan.publish}`)
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `publish=${plan.publish}\n`)
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main()
