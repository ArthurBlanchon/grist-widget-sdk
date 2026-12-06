// ADR 0028, decision 3: a dependency change is delivery when it moves an
// existing direct dependency's range, and the lockfile it gives resolves
// every package it adds or changes from the registry, with the registry's
// integrity, older than minimumReleaseAge. Everything else in a manifest, the
// workspace file or the lockfile is a guardrail.
//
// These functions read the files as text and data, as pnpm writes them
// (lockfile v9, two spaces per level): they run none of it. The registry is
// asked through `lookup`, so the tests run offline. Node's built-ins only.

/** A plain semver range: comparators, `||`, hyphen ranges, x-ranges. No tag, alias, protocol, path or URL. */
export function isPlainRange(value) {
  if (typeof value !== "string" || !value.trim()) return false
  const version = String.raw`v?(?:\d+|[xX*])(?:\.(?:\d+|[xX*])){0,2}(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?`
  const comparator = new RegExp(`^(?:[\\^~]|[<>]=?|=)?${version}$`)
  const hyphen = new RegExp(`^${version}\\s+-\\s+${version}$`)
  return value.split("||").every((set) => {
    const s = set.trim()
    if (!s) return false
    if (hyphen.test(s)) return true
    return s.split(/\s+/).every((c) => comparator.test(c))
  })
}

/** A specifier a manifest or the lockfile may move to: a plain range, or the workspace catalog. */
const isRangeOrCatalog = (value) => isPlainRange(value) || /^catalog:[A-Za-z0-9_-]*$/.test(value ?? "")

export const DEPENDENCY_FIELDS = ["dependencies", "devDependencies", "optionalDependencies"]

/**
 * What changed between two package.json texts, beside dependency ranges:
 * `{ ranges: [{ field, name, from, to }], problems: [], versionChanged }`.
 * `version` is reported apart: only the Version Packages pull request moves it.
 */
export function manifestChange(baseText, headText) {
  const problems = []
  let base
  let head
  try {
    base = JSON.parse(baseText)
    head = JSON.parse(headText)
  } catch {
    return { ranges: [], problems: ["not JSON"], versionChanged: false }
  }
  const ranges = []
  const strip = (m) => {
    const copy = { ...m }
    delete copy.version
    for (const f of DEPENDENCY_FIELDS) delete copy[f]
    return copy
  }
  if (JSON.stringify(strip(base)) !== JSON.stringify(strip(head))) problems.push("changes more than its dependency ranges")
  for (const field of DEPENDENCY_FIELDS) {
    const from = base[field] ?? {}
    const to = head[field] ?? {}
    for (const name of Object.keys(to)) {
      if (!(name in from)) problems.push(`adds the dependency ${name}`)
      else if (from[name] !== to[name]) {
        if (!isRangeOrCatalog(from[name])) problems.push(`${name}: moves from ${from[name]}, which isn't a range`)
        else if (!isRangeOrCatalog(to[name])) problems.push(`${name}: ${to[name]} isn't a plain range`)
        else ranges.push({ field, name, from: from[name], to: to[name] })
      }
    }
    for (const name of Object.keys(from)) if (!(name in to)) problems.push(`removes the dependency ${name}`)
  }
  return { ranges, problems, versionChanged: base.version !== head.version }
}

/**
 * A pnpm-workspace.yaml change is delivery when only the values of existing
 * entries under `catalog:` (or a named catalog under `catalogs:`) move, each
 * to a plain range. Line by line: the same lines, in the same order.
 */
export function workspaceChange(baseText, headText) {
  const a = baseText.split("\n")
  const b = headText.split("\n")
  if (a.length !== b.length) return { problems: ["adds or removes lines"] }
  const problems = []
  let section = null
  for (let i = 0; i < a.length; i++) {
    const top = /^([A-Za-z][\w-]*):/.exec(a[i])
    if (top) section = top[1]
    if (a[i] === b[i]) continue
    const entry = /^(\s+)('[^']+'|"[^"]+"|[^\s:'"][^:]*):\s*(\S.*?)\s*$/
    const x = entry.exec(a[i])
    const y = entry.exec(b[i])
    const inCatalog = section === "catalog" || (section === "catalogs" && x && x[1].length >= 4)
    const value = (m) => m[3].replace(/\s+#.*$/, "").replace(/^(['"])(.*)\1$/, "$2")
    if (!inCatalog || !x || !y || x[1] !== y[1] || x[2] !== y[2]) {
      problems.push(`line ${i + 1}: changes more than a catalog range`)
    } else if (!isPlainRange(value(y))) {
      problems.push(`line ${i + 1}: ${value(y)} isn't a plain range`)
    }
  }
  return { problems }
}

/** The `minimumReleaseAge` (minutes) a pnpm-workspace.yaml sets, or null. */
export function minimumReleaseAge(workspaceText) {
  const m = /^minimumReleaseAge:\s*(\d+)\s*$/m.exec(workspaceText ?? "")
  return m ? Number(m[1]) : null
}

/** A lockfile's top-level sections, by name, as text. */
export function sections(lockText) {
  const out = {}
  let name = null
  for (const line of lockText.split("\n")) {
    const m = /^([A-Za-z][\w-]*):/.exec(line)
    if (m) {
      name = m[1]
      out[name] = [line]
    } else if (name) out[name].push(line)
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.join("\n").trimEnd()]))
}

const sortedLines = (text) => (text ?? "").split("\n").filter((l) => l.trim()).sort().join("\n")

const unquote = (s) => s.replace(/^'(.*)'$/, "$1").replace(/^"(.*)"$/, "$1")

/** The `packages:` section's entries: `{ "name@version": text }`. */
export function packageEntries(section) {
  const out = {}
  let key = null
  for (const line of (section ?? "").split("\n").slice(1)) {
    const m = /^ {2}(\S.*):\s*$/.exec(line)
    if (m) {
      key = unquote(m[1])
      out[key] = []
    } else if (key && line.trim()) out[key].push(line.trim())
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.join("\n")]))
}

/**
 * The direct dependencies an `importers:` (or `catalogs:`) section records:
 * `{ "<importer> <field> <name>": { specifier, version } }` (for a catalog,
 * `"<catalog> <name>"`).
 */
export function directEntries(section) {
  const out = {}
  const path = []
  for (const line of (section ?? "").split("\n").slice(1)) {
    if (!line.trim()) continue
    const indent = line.length - line.trimStart().length
    const m = /^\s*('[^']*'|"[^"]*"|[^:]+):\s*(.*)$/.exec(line)
    if (!m) continue
    const depth = indent / 2 - 1
    path.length = depth
    const key = unquote(m[1].trim())
    const value = unquote(m[2].trim())
    // importers: <importer> <field> <name>; catalogs: <catalog> <name>.
    if (depth >= 2 && (key === "specifier" || key === "version")) {
      const id = path.slice(0, depth).join(" ")
      out[id] ??= {}
      out[id][key] = value
    } else path[depth] = key
  }
  return out
}

/** `name@version` to `[name, version]`, the name scoped or not. */
export function splitKey(key) {
  const at = key.indexOf("@", 1)
  return at === -1 ? [key, ""] : [key.slice(0, at), key.slice(at + 1)]
}

const PLAIN_VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/
const REGISTRY_RESOLUTION = /^resolution: \{integrity: (sha512-[A-Za-z0-9+/]+={0,2})\}$/

/**
 * What a lockfile change needs from the registry, and what it may not do:
 * `{ toCheck: [{ name, version, integrity }], problems: [] }`.
 * - every section but importers, catalogs, packages and snapshots stays as
 *   it was (settings, overrides, patched dependencies...);
 * - a direct dependency it adds, or one it moves to anything but a plain
 *   range (or the catalog) and a plain version, is a problem;
 * - every package is resolved from the registry by integrity, and each one
 *   added or changed is to be checked there.
 */
export function lockfileChange(baseText, headText) {
  const problems = []
  const a = sections(baseText)
  const b = sections(headText)
  const free = new Set(["importers", "catalogs", "packages", "snapshots"])
  // overrides is a flat map pnpm may write in another order: compared as a set.
  const same = (name) => (name === "overrides" ? sortedLines(a[name]) === sortedLines(b[name]) : a[name] === b[name])
  for (const name of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (!free.has(name) && !same(name)) problems.push(`its ${name} section changes`)
  }
  for (const section of ["importers", "catalogs"]) {
    const from = directEntries(a[section])
    const to = directEntries(b[section])
    for (const [id, entry] of Object.entries(to)) {
      const was = from[id]
      if (!was) {
        problems.push(`${section}: adds ${id}`)
        continue
      }
      if (was.specifier !== entry.specifier && !isRangeOrCatalog(entry.specifier)) {
        problems.push(`${section}: ${id} moves to ${entry.specifier}, not a plain range`)
      }
      // A version's peers, in parentheses, may move with the packages they
      // name; the version itself only to a registry version.
      const version = (entry.version ?? "").replace(/\(.*$/, "")
      if (version !== (was.version ?? "").replace(/\(.*$/, "") && !PLAIN_VERSION.test(version)) {
        problems.push(`${section}: ${id} resolves to ${version}, not a registry version`)
      }
    }
  }
  const from = packageEntries(a.packages)
  const to = packageEntries(b.packages)
  const toCheck = []
  for (const [key, text] of Object.entries(to)) {
    const [name, version] = splitKey(key)
    const resolution = text.split("\n").find((l) => l.startsWith("resolution:")) ?? ""
    const integrity = REGISTRY_RESOLUTION.exec(resolution)?.[1]
    if (!name || !PLAIN_VERSION.test(version) || !integrity) {
      problems.push(`packages: ${key} isn't resolved from the registry by integrity`)
      continue
    }
    const was = from[key]?.split("\n").find((l) => l.startsWith("resolution:"))
    if (was !== resolution) toCheck.push({ name, version, integrity })
  }
  return { toCheck, problems }
}

/**
 * Each package against the registry: its integrity is the registry's, and it
 * was published at least `minAgeMinutes` before `now`. `lookup(name)` gives
 * the registry's document for the package (`versions`, `time`), or throws.
 */
export async function checkRegistry(packages, { lookup, minAgeMinutes, now = Date.now() }) {
  const problems = []
  if (!Number.isFinite(minAgeMinutes) || minAgeMinutes <= 0) return ["the base sets no minimumReleaseAge"]
  const byName = new Map()
  for (const p of packages) byName.set(p.name, [...(byName.get(p.name) ?? []), p])
  for (const [name, list] of byName) {
    let doc
    try {
      doc = await lookup(name)
    } catch (e) {
      problems.push(`${name}: the registry couldn't be read (${e.message})`)
      continue
    }
    for (const { version, integrity } of list) {
      const dist = doc?.versions?.[version]?.dist
      if (!dist) problems.push(`${name}@${version}: not on the registry`)
      else if (dist.integrity !== integrity) problems.push(`${name}@${version}: its integrity isn't the registry's`)
      const published = Date.parse(doc?.time?.[version] ?? "")
      if (!Number.isFinite(published)) problems.push(`${name}@${version}: no publish time on the registry`)
      else if (now - published < minAgeMinutes * 60_000) {
        problems.push(`${name}@${version}: published ${new Date(published).toISOString()}, under minimumReleaseAge (${minAgeMinutes} minutes)`)
      }
    }
  }
  return problems
}
