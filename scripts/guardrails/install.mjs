// What weakens an install's defences in a change (ADR 0006, ADR 0034):
// ci.yml's `supply-chain` job runs supply-chain.mjs, which reads the change
// through these functions. Each line they return blocks; only the
// maintainer merges past it, with main's ruleset's bypass. The files are
// read as text and data, never installed or run; the registry is asked
// through `lookup`, so the tests run offline. Node's built-ins, and git.

import { execFileSync } from "node:child_process"

import { checkRegistry, lockfileChange, manifestDefences, minimumReleaseAge, workspaceDefences } from "./deps.mjs"

/**
 * Paths where every change protects an install, or runs at one or at a
 * commit, on the maintainer's machine, the agents' and CI's: an `.npmrc`
 * (the registry, scripts, trust), a pnpmfile (code pnpm runs at every
 * install), and the git hooks the root's `prepare` installs. Always
 * blocked; `.github/CODEOWNERS` gives the same paths to the maintainer
 * (install.test.mjs).
 */
export const INSTALL_BLOCKED = [/(^|\/)\.npmrc(\/|$)/i, /(^|\/)\.pnpmfile\.[^/]*$/i, /^\.githooks\//]

/** One line of the job's output: no control character, so nothing in it reads as a workflow command. */
const oneLine = (s) => String(s).replace(/[\u0000-\u001f\u007f]/g, "?")
const code = (s) => "`" + String(s).replace(/[`\u0000-\u001f\u007f]/g, "?") + "`"

const REGULAR = new Set(["100644", "100755"])

/**
 * What in a change weakens an install's defences, as lines, and the
 * lockfile's packages and edges to hold to the registry. `files`:
 * `[{ status, path, mode }]` (parseRawDiff); `read.base(path)` and
 * `read.head(path)` give a file's text or null.
 */
export function installBlocks({ files, read }) {
  const blocked = []
  const checks = []
  const edges = []
  for (const { status, path, mode } of files) {
    const block = (text) => blocked.push(`${code(path)}: ${text}`)
    if (INSTALL_BLOCKED.some((re) => re.test(path))) {
      block("an `.npmrc`, a pnpmfile or a git hook: what protects an install, or runs at one or at a commit")
      continue
    }
    const manifest = /(^|\/)package\.json$/.test(path)
    const workspace = /(^|\/)pnpm-workspace\.yaml$/.test(path)
    const lockfile = /(^|\/)pnpm-lock\.yaml$/.test(path)
    if (!manifest && !workspace && !lockfile) continue
    if (status !== "D" && mode !== undefined && !REGULAR.has(mode)) {
      block(`not a regular file (mode ${oneLine(mode)}): an install would read what it points to, unchecked`)
      continue
    }
    if (manifest && status !== "D") {
      for (const p of manifestDefences(status === "A" ? null : read.base(path), read.head(path))) block(oneLine(p))
    }
    if (workspace) {
      if (status === "D") block("removes a workspace file, and minimumReleaseAge with it")
      else for (const p of workspaceDefences(status === "A" ? null : read.base(path), read.head(path))) block(oneLine(p))
    }
    if (lockfile && status === "A") block("a lockfile added: the check can't hold it to the registry")
    if (path === "pnpm-lock.yaml" && status === "M") {
      const change = lockfileChange(read.base(path), read.head(path))
      if (change.blocked.length) block(change.blocked.map(oneLine).join("; "))
      checks.push(...change.toCheck)
      edges.push(...change.edges)
    }
  }
  return { blocked, checks, edges }
}

/**
 * Every line that blocks: installBlocks's, and what the registry doesn't
 * vouch for in the lockfile's changes (a frozen install trusts the
 * lockfile), against the stricter of the merge-base's and main's tip's
 * `minimumReleaseAge` (`tip.read`).
 */
export async function supplyChainProblems({ files, read, tip, lookup, now }) {
  const { blocked, checks, edges } = installBlocks({ files, read })
  if (!checks.length && !edges.length) return blocked
  const ages = [read.base("pnpm-workspace.yaml"), tip?.read("pnpm-workspace.yaml")].filter((t) => t != null).map(minimumReleaseAge)
  const minAge = ages.some((x) => x === null) ? null : Math.max(...ages)
  const problems = await checkRegistry(checks, { lookup, minAgeMinutes: minAge ?? NaN, now, edges })
  return [...blocked, ...problems.map((p) => `registry: ${oneLine(p)}`)]
}

const git = (args, options = {}) =>
  execFileSync("git", ["-c", "core.hooksPath=/dev/null", ...args], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, ...options })

/** A file's text at a commit, or null. */
export function reader(commit) {
  const cache = new Map()
  return (path) => {
    if (!cache.has(path)) {
      let text = null
      try {
        text = git(["cat-file", "blob", `${commit}:${path}`], { stdio: ["ignore", "pipe", "ignore"] })
      } catch {
        text = null
      }
      cache.set(path, text)
    }
    return cache.get(path)
  }
}

/**
 * git's `diff --raw -z --no-renames`: `[{ status, path, mode }]`, `mode` the
 * new one (000000 for a deletion), so a symlink or a submodule is seen.
 */
export function parseRawDiff(z) {
  const parts = z.split("\0")
  const out = []
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const m = /^:(\d{6}) (\d{6}) [0-9a-f]+ [0-9a-f]+ ([A-Z])\d*$/.exec(parts[i])
    if (!m) throw new Error("git's diff couldn't be read")
    out.push({ status: m[3], path: parts[i + 1], mode: m[2] })
  }
  return out
}

/**
 * A package's registry URL. The name comes from the change's lockfile, so
 * it must be an npm name (lower case, at most one scope) before it goes
 * into a URL; anything else throws, and the job fails.
 */
export function registryUrl(name) {
  if (!/^(@[a-z0-9~-][a-z0-9._~-]*\/)?[a-z0-9~-][a-z0-9._~-]*$/.test(name) || name.length > 214) throw new Error("not an npm package name")
  return `https://registry.npmjs.org/${name.replaceAll("/", "%2f")}`
}

/** The registry's document for a package, cached for the run. */
const documents = new Map()
export async function lookup(name) {
  if (!documents.has(name)) {
    documents.set(
      name,
      (async () => {
        const res = await fetch(registryUrl(name), { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(60_000) })
        if (!res.ok) throw new Error(`${res.status}`)
        return res.json()
      })(),
    )
  }
  return documents.get(name)
}
