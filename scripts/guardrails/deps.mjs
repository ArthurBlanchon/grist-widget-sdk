// ADR 0028, decision 3: a dependency change is delivery when it moves an
// existing direct dependency's range, and the lockfile it gives resolves
// every package it adds or changes from the registry, with the registry's
// integrity, older than minimumReleaseAge. Everything else in a manifest, the
// workspace file or the lockfile is a warning (ADR 0031, decision 3), apart
// from what weakens an install's defences, which blocks (decision 4): the
// functions return it apart, as `blocked`.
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

/** `1.2.3-pre.1` to `{ v: [1, 2, 3], pre: ["pre", "1"] }`, or null. */
function parseVersion(text) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(text)
  return m ? { v: [+m[1], +m[2], +m[3]], pre: m[4] ? m[4].split(".") : [] } : null
}

function comparePre(a, b) {
  if (!a.length || !b.length) return (b.length ? 1 : 0) - (a.length ? 1 : 0)
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] === undefined) return -1
    if (b[i] === undefined) return 1
    if (a[i] === b[i]) continue
    const na = /^\d+$/.test(a[i])
    const nb = /^\d+$/.test(b[i])
    if (na && nb) return +a[i] - +b[i]
    if (na !== nb) return na ? -1 : 1
    return a[i] < b[i] ? -1 : 1
  }
  return 0
}

function compare(a, b) {
  for (let i = 0; i < 3; i++) if (a.v[i] !== b.v[i]) return a.v[i] - b.v[i]
  return comparePre(a.pre, b.pre)
}

/** Whether `to` is a plain version above `from`. */
export function raisesVersion(from, to) {
  const a = parseVersion(String(from ?? ""))
  const b = parseVersion(String(to ?? ""))
  return Boolean(a && b && compare(b, a) > 0)
}

const ver = (major, minor, patch, pre = []) => ({ v: [major, minor, patch], pre })
/** The lowest version of a range's upper bound, as npm writes it: `<2.0.0-0`. */
const below = (major, minor, patch) => ver(major, minor, patch, ["0"])

/** One comparator of a range as plain `[op, version]` bounds, as npm's semver reads it; null if it isn't one. */
function bounds(op, text) {
  const m = /^v?(\d+|[xX*])(?:\.(\d+|[xX*]))?(?:\.(\d+|[xX*]))?(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(text)
  if (!m) return null
  const num = (x) => (x === undefined || /^[xX*]$/.test(x) ? null : +x)
  const [M, mi, p] = [num(m[1]), num(m[2]), num(m[3])]
  const pre = m[4] ? m[4].split(".") : []
  if (M === null) return op === "<" || op === ">" ? [["<", ver(0, 0, 0, ["0"])]] : []
  const full = mi !== null && p !== null
  switch (op) {
    case "":
    case "=":
      if (full) return [["=", ver(M, mi, p, pre)]]
      return mi === null ? [[">=", ver(M, 0, 0)], ["<", below(M + 1, 0, 0)]] : [[">=", ver(M, mi, 0)], ["<", below(M, mi + 1, 0)]]
    case "~":
      if (mi === null) return [[">=", ver(M, 0, 0)], ["<", below(M + 1, 0, 0)]]
      return [[">=", ver(M, mi, p ?? 0, full ? pre : [])], ["<", below(M, mi + 1, 0)]]
    case "^": {
      if (mi === null) return [[">=", ver(M, 0, 0)], ["<", below(M + 1, 0, 0)]]
      const low = ver(M, mi, p ?? 0, full ? pre : [])
      if (M > 0) return [[">=", low], ["<", below(M + 1, 0, 0)]]
      if (mi > 0 || p === null) return [[">=", low], ["<", below(0, mi + 1, 0)]]
      return [[">=", low], ["<", below(0, 0, p + 1)]]
    }
    case ">":
      if (full) return [[">", ver(M, mi, p, pre)]]
      return mi === null ? [[">=", ver(M + 1, 0, 0)]] : [[">=", ver(M, mi + 1, 0)]]
    case ">=":
      return [[">=", ver(M, mi ?? 0, p ?? 0, full ? pre : [])]]
    case "<":
      return [["<", full ? ver(M, mi, p, pre) : below(M, mi ?? 0, 0)]]
    case "<=":
      if (full) return [["<=", ver(M, mi, p, pre)]]
      return mi === null ? [["<", below(M + 1, 0, 0)]] : [["<", below(M, mi + 1, 0)]]
  }
  return null
}

/**
 * Whether a registry version satisfies a plain range, as npm's semver reads
 * it (a prerelease only where a comparator of the same version names one).
 * A range it can't read satisfies nothing: the caller then asks the
 * maintainer.
 */
export function satisfies(versionText, range) {
  const version = parseVersion(versionText)
  if (!version || typeof range !== "string") return false
  return range.split("||").some((set) => {
    const s = set.trim()
    const list = []
    const hyphen = /^(\S+)\s+-\s+(\S+)$/.exec(s)
    if (hyphen) {
      const low = bounds(">=", hyphen[1])
      const high = bounds("<=", hyphen[2])
      if (!low || !high) return false
      list.push(...low, ...high)
    } else if (s) {
      for (const c of s.split(/\s+/)) {
        const m = /^(<=|>=|<|>|=|\^|~)?(.+)$/.exec(c)
        const b = m && bounds(m[1] ?? "", m[2])
        if (!b) return false
        list.push(...b)
      }
    }
    const ok = list.every(([op, b]) => {
      const c = compare(version, b)
      return { "=": c === 0, ">": c > 0, ">=": c >= 0, "<": c < 0, "<=": c <= 0 }[op]
    })
    if (!ok) return false
    if (!version.pre.length) return true
    return list.some(([, b]) => b.pre.length && b.v.every((n, i) => n === version.v[i]))
  })
}

/** A plain range's one interval, `{ low, high: { v, op } }`; null with `||`, or with no bound on either side. */
function interval(range) {
  if (!isPlainRange(range) || range.includes("||")) return null
  const s = range.trim()
  const list = []
  const hyphen = /^(\S+)\s+-\s+(\S+)$/.exec(s)
  if (hyphen) list.push(...(bounds(">=", hyphen[1]) ?? []), ...(bounds("<=", hyphen[2]) ?? []))
  else {
    for (const c of s.split(/\s+/)) {
      const m = /^(<=|>=|<|>|=|\^|~)?(.+)$/.exec(c)
      const b = m && bounds(m[1] ?? "", m[2])
      if (!b) return null
      list.push(...b)
    }
  }
  let low = null
  let high = null
  for (const [op, v] of list) {
    if ((op === ">=" || op === ">" || op === "=") && (!low || compare(v, low) > 0)) low = v
    if (op === "<" || op === "<=" || op === "=") {
      const c = high ? compare(v, high.v) : -1
      if (c < 0 || (c === 0 && op === "<")) high = { v, op: op === "<" ? "<" : "<=" }
    }
  }
  return low && high ? { low, high } : null
}

/** A version's release line, as npm's caret reads it: its major; below 1.0.0, its minor; below 0.1.0, its patch. */
const releaseLine = ({ v: [M, m, p] }) => (M > 0 ? [M] : m > 0 ? [0, m] : [0, 0, p])
/** The lowest version past a release line. */
const lineEnd = (l) => (l.length === 1 ? below(l[0] + 1, 0, 0) : l.length === 2 ? below(0, l[1] + 1, 0) : below(0, 0, l[2] + 1))

/**
 * Whether a range moved from `from` to `to` may take a new major: `to`
 * starts on another release line than `from`, or allows a version past
 * it (npm's caret: a 0.x minor is a major). A range with no upper bound
 * (`>=1.0.0`, `*`), `||` or an undefined one counts as a major: in doubt,
 * a major (`AGENTS.md`). So the lockfile can't move a dependency to
 * another major under a range that stays: every range the check lets
 * through has one line.
 */
export function movesMajor(from, to) {
  const a = interval(from)
  const b = interval(to)
  if (!a || !b) return true
  const line = releaseLine(a.low)
  if (releaseLine(b.low).join(".") !== line.join(".")) return true
  // `<9.0.0` admits no 9.x, as npm's semver reads it (no prerelease
  // unless a comparator names one), so it ends the line as `<9.0.0-0` does.
  const end = lineEnd(line)
  if (b.high.op === "<" && !b.high.v.pre.length) return compare({ v: b.high.v.v, pre: [] }, { v: end.v, pre: [] }) > 0
  const c = compare(b.high.v, end)
  return b.high.op === "<" ? c > 0 : c >= 0
}

/**
 * What builds or checks by its role, whatever field lists it (ADR 0030,
 * decision 2): Vite and its plugins, Tailwind, shadcn, PostCSS, TypeScript,
 * ESLint and Prettier and their plugins, Vitest, Playwright, jsdom, the
 * bundlers and the CLIs that build, pack or release. `_shared` and the
 * template list some under `dependencies`.
 */
export const BUILD_TOOL =
  /^(?:vite|vitest|typescript|typescript-eslint|eslint|prettier|postcss|tailwindcss|shadcn|tsup|turbo|esbuild|rollup|playwright|jsdom|@changesets\/cli|@microsoft\/api-extractor|(?:eslint|prettier|postcss|vite|rollup)-(?:plugin|config)-[\w.-]+|[\w.-]+-vite-plugin|@(?:vitejs|vitest|tailwindcss|eslint|typescript-eslint|rollup|esbuild|playwright)\/[\w.-]+|@[\w.-]+\/(?:vite-plugin|eslint-plugin|eslint-config|prettier-plugin)(?:-[\w.-]+)?)$/

/** The manifests whose every dependency builds or checks: the root's, and the site's (its build places the released widgets). */
const BUILD_MANIFESTS = new Set(["package.json", "apps/www/package.json"])

/**
 * Whether a dependency builds or checks (ADR 0030, decision 2): listed in
 * `devDependencies`, in the root's or the site's manifest, or a build tool
 * by its name, whatever field lists it.
 */
export const buildsOrChecks = (path, field, name) => field === "devDependencies" || BUILD_MANIFESTS.has(path) || BUILD_TOOL.test(name)

/**
 * The catalog entries a pnpm-workspace.yaml sets: `{ "<catalog> <name>":
 * range }`, the default catalog as `default`.
 */
export function catalogEntries(workspaceText) {
  const out = {}
  let section = null
  let named = null
  for (const line of (workspaceText ?? "").split("\n")) {
    const top = /^([A-Za-z][\w-]*):/.exec(line)
    if (top) {
      section = top[1]
      named = null
      continue
    }
    const m = /^( +)('[^']+'|"[^"]+"|[^\s:'"#][^:]*):\s*(.*?)\s*$/.exec(line)
    if (!m) continue
    const key = m[2].replace(/^(['"])(.*)\1$/, "$2")
    const value = m[3].replace(/(?:^|\s+)#.*$/, "").replace(/^(['"])(.*)\1$/, "$2")
    if (section === "catalog" && m[1].length === 2) out[`default ${key}`] = value
    else if (section === "catalogs" && m[1].length === 2) named = key
    else if (section === "catalogs" && m[1].length === 4 && named) out[`${named} ${key}`] = value
  }
  return out
}

/** A specifier's range: itself, or for `catalog:` the entry `catalogs` (from catalogEntries) gives; undefined if none. */
export function resolveRange(specifier, name, catalogs) {
  const m = /^catalog:(.*)$/.exec(specifier ?? "")
  return m ? catalogs[`${m[1] || "default"} ${name}`] : specifier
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
 * `moved`: `[{ catalog, name, from, to }]`, the default catalog as `default`.
 */
export function workspaceChange(baseText, headText) {
  const a = baseText.split("\n")
  const b = headText.split("\n")
  if (a.length !== b.length) return { problems: ["adds or removes lines"], moved: [] }
  const problems = []
  const moved = []
  let section = null
  let named = null
  for (let i = 0; i < a.length; i++) {
    const top = /^([A-Za-z][\w-]*):/.exec(a[i])
    if (top) {
      section = top[1]
      named = null
    }
    const name = section === "catalogs" && /^ {2}('[^']+'|"[^"]+"|[^\s:'"#][^:]*):\s*(?:#.*)?$/.exec(a[i])
    if (name) named = name[1].replace(/^(['"])(.*)\1$/, "$2")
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
    } else {
      const catalog = section === "catalog" ? "default" : named
      moved.push({ catalog, name: x[2].replace(/^(['"])(.*)\1$/, "$2"), from: value(x), to: value(y) })
    }
  }
  return { problems, moved }
}

/** The `minimumReleaseAge` (minutes) a pnpm-workspace.yaml sets, or null. */
export function minimumReleaseAge(workspaceText) {
  const m = /^minimumReleaseAge:\s*(\d+)\s*$/m.exec(workspaceText ?? "")
  return m ? Number(m[1]) : null
}

/**
 * The scripts npm or pnpm run on their own, at install, at a commit's
 * `prepare`, or when packing and publishing: a manifest that adds or
 * changes one runs new code on every machine that installs (ADR 0031,
 * decision 4). A pre or post script of any of them too.
 */
export const LIFECYCLE_SCRIPTS = new Set(
  ["install", "prepare", "publish", "pack", "uninstall", "version", "shrinkwrap"].flatMap((n) => [n, `pre${n}`, `post${n}`]).concat(["prepublishOnly", "dependencies", "pnpm:devPreinstall"]),
)

/**
 * What a package.json change does to an install's defences (ADR 0031,
 * decision 4): a lifecycle script added or changed, or its `pnpm` field
 * (pnpm's settings, `onlyBuiltDependencies` among them) changed. A new
 * manifest is read against `{}`; removing either is free. Returns the
 * problems, [] if none.
 */
export function manifestDefences(baseText, headText) {
  let base
  let head
  try {
    base = baseText == null ? {} : JSON.parse(baseText)
    head = JSON.parse(headText)
  } catch {
    return ["not JSON: the check can't read its lifecycle scripts"]
  }
  if (!head || typeof head !== "object" || Array.isArray(head)) return ["not a JSON object: the check can't read its lifecycle scripts"]
  const problems = []
  const scripts = (m) => (m && typeof m.scripts === "object" && m.scripts !== null ? m.scripts : {})
  if (head.scripts !== undefined && (typeof head.scripts !== "object" || head.scripts === null || Array.isArray(head.scripts))) {
    problems.push("its scripts aren't an object")
  }
  for (const [name, value] of Object.entries(scripts(head))) {
    if (LIFECYCLE_SCRIPTS.has(name) && value !== scripts(base)[name]) problems.push(`adds or changes the lifecycle script ${name}`)
  }
  if (head.pnpm !== undefined && JSON.stringify(head.pnpm) !== JSON.stringify(base?.pnpm)) problems.push("changes its `pnpm` settings")
  return problems
}

/** pnpm-workspace.yaml's settings an agent may change with a warning: what is installed, not how. */
const WORKSPACE_FREE = new Set(["packages", "catalog", "catalogs", "overrides"])
/** Lists of packages let past a defence: adding one weakens it, removing one is free. */
const WORKSPACE_ALLOW = new Set(["minimumReleaseAgeExclude", "allowBuilds", "onlyBuiltDependencies"])

/**
 * pnpm-workspace.yaml's top-level settings: `Map(name, [lines])`, its
 * comments and blank lines left out, or null if the check can't read it so
 * (an indented line before any key, a top-level line that isn't a plain
 * `key:`, a key twice).
 */
export function workspaceSettings(text) {
  const out = new Map()
  let name = null
  for (const line of String(text ?? "").split("\n")) {
    if (!line.trim() || /^\s*#/.test(line)) continue
    if (/^\S/.test(line)) {
      const m = /^([A-Za-z][\w-]*):(.*)$/.exec(line)
      if (!m || out.has(m[1])) return null
      name = m[1]
      out.set(name, [line.replace(/\s+#.*$/, "").trimEnd()])
    } else if (name) out.get(name).push(line.replace(/\s+#.*$/, "").trimEnd())
    else return null
  }
  return out
}

/**
 * What a pnpm-workspace.yaml change does to an install's defences (ADR
 * 0031, decision 4): `minimumReleaseAge` lowered or removed, a package added
 * to `minimumReleaseAgeExclude`, `allowBuilds` or `onlyBuiltDependencies`
 * (other than as `false`), or any other setting but the packages, the
 * catalogs and the overrides changed. Keeping or tightening them is free.
 * `baseText` null: a workspace file added, read against none. Returns the
 * problems, [] if none.
 */
export function workspaceDefences(baseText, headText) {
  const base = baseText == null ? new Map() : workspaceSettings(baseText)
  const head = workspaceSettings(headText)
  if (!base || !head) return ["not in the layout the check reads (plain top-level keys, each once)"]
  const problems = []
  const age = (lines) => (lines?.length === 1 ? (/^minimumReleaseAge:\s*(\d+)$/.exec(lines[0])?.[1] ?? null) : null)
  for (const name of new Set([...base.keys(), ...head.keys()])) {
    const [from, to] = [base.get(name), head.get(name)]
    if (WORKSPACE_FREE.has(name) || JSON.stringify(from) === JSON.stringify(to)) continue
    if (name === "minimumReleaseAge") {
      const [a, b] = [age(from), age(to)]
      if (b === null) problems.push("removes minimumReleaseAge, or sets it to what the check can't read")
      else if (from && (a === null || Number(b) < Number(a))) problems.push(`lowers minimumReleaseAge from ${a} to ${b}`)
    } else if (WORKSPACE_ALLOW.has(name)) {
      const had = new Set((from ?? []).map((l) => l.trim()))
      const added = (to ?? []).map((l) => l.trim()).filter((l) => !had.has(l) && l !== `${name}:` && !/:\s*false$/.test(l))
      if (added.length) problems.push(`adds to ${name}: ${added.join(", ")}`)
    } else problems.push(`changes the setting ${name}`)
  }
  return problems
}

/** Keys pnpm writes with an inline collection as their value, at 4 spaces in `packages:`. */
const FLOW_KEYS = new Set(["resolution", "engines", "cpu", "os", "libc"])

/**
 * Why a lockfile isn't in the layout pnpm v9 writes, or [] if it is. The
 * other functions here read the lockfile line by line, as pnpm writes it;
 * YAML allows the same data written otherwise (inline collections, other
 * indentation, anchors, tags, block scalars, duplicate keys...), which they
 * would misread and pnpm would not. So anything else is refused:
 * - two spaces per level, a key with no value always opening a level;
 * - `key:`, `key: scalar` or `- scalar` lines only, top-level keys
 *   unquoted, no key twice under the same parent;
 * - an inline collection only as pnpm writes one: `{}` for a whole entry,
 *   or one flat `{…}`/`[…]` under `resolution`, `engines`, `cpu`, `os` or
 *   `libc`;
 * - a scalar plain or single-quoted, never an anchor, alias, tag, block
 *   scalar or flow collection.
 */
export function layoutProblems(text) {
  const problems = []
  const lines = text.split("\n")
  const stack = [] // { indent, keys }: the keys opened, and their children's names
  let top = { keys: new Set() }
  let openIndent = null // the indent of a key line with no value, just read
  const scalar = (v) =>
    /^'(?:[^']|'')*'$/.test(v) || (/^[^\s'"{}\[\],&*!|>%@`#?:-][^]*$/.test(v) && !/: |\s#/.test(v)) || /^-\d/.test(v) || /^-[^\s]/.test(v)
  for (let n = 0; n < lines.length; n++) {
    const line = lines[n]
    const at = `line ${n + 1}`
    if (!line.trim()) continue
    if (/[\t\r]/.test(line)) return [`${at}: a tab or carriage return`]
    const indent = line.length - line.trimStart().length
    const body = line.slice(indent)
    while (stack.length && stack.at(-1).indent >= indent) stack.pop()
    const expected = stack.length ? stack.at(-1).indent + 2 : 0
    if (openIndent !== null && indent !== openIndent + 2) return [`${at}: a key with no value and nothing under it, or a level not two spaces deeper`]
    if (indent !== expected) return [`${at}: indented ${indent}, not ${expected}`]
    openIndent = null
    const siblings = stack.length ? stack.at(-1).keys : top.keys
    let m
    if ((m = /^- (.+)$/.exec(body))) {
      if (!scalar(m[1])) return [`${at}: a list item that isn't a plain scalar`]
      continue
    }
    m = /^('(?:[^']|'')*'|[^\s'"{}\[\],&*!|>%@`#?\-][^:]*?|@[^\s:'"{}\[\]][^:]*?|-[^\s:][^:]*?):(?: (.*))?$/.exec(body)
    if (!m) return [`${at}: not a \`key:\` or \`key: value\` line`]
    const key = m[1]
    if (indent === 0 && !/^[A-Za-z][\w-]*$/.test(key)) return [`${at}: a top-level key that isn't plain`]
    if (siblings.has(key)) return [`${at}: ${key} twice under the same parent`]
    siblings.add(key)
    const value = m[2]
    if (value === undefined) {
      openIndent = indent
      stack.push({ indent, keys: new Set() })
      continue
    }
    if (value === "{}" && indent === 2) continue
    if (/^[{\[]/.test(value)) {
      if (!(indent === 4 && FLOW_KEYS.has(key) && /^(\{[^{}\[\]&!]*\}|\[[^{}\[\]&!]*\])$/.test(value))) return [`${at}: an inline collection where pnpm writes none`]
      continue
    }
    if (!scalar(value)) return [`${at}: a value that isn't a plain or single-quoted scalar`]
  }
  if (openIndent !== null) problems.push("the last key has no value")
  return problems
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

/**
 * The `snapshots:` section's entries: `{ "name@version(peers)": { name:
 * value } }`, the resolved dependencies (and optional ones) of each.
 */
export function snapshotEntries(section) {
  const out = {}
  let key = null
  let field = null
  for (const line of (section ?? "").split("\n").slice(1)) {
    let m
    if ((m = /^ {2}(\S.*?):\s*(\{\})?\s*$/.exec(line))) {
      key = unquote(m[1])
      out[key] = {}
      field = null
    } else if ((m = /^ {4}(\S.*?):\s*$/.exec(line))) field = m[1]
    else if (key && (field === "dependencies" || field === "optionalDependencies") && (m = /^ {6}('[^']*'|"[^"]*"|[^:\s]+):\s*(.+?)\s*$/.exec(line))) {
      out[key][unquote(m[1])] = unquote(m[2])
    }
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
 * `{ toCheck: [{ name, version, integrity }], edges: [{ parent,
 * parentVersion, dep, version }], problems: [], blocked: [] }`, `blocked`
 * what weakens an install's defences (ADR 0031, decision 4).
 * - every section but importers, catalogs, packages and snapshots stays as
 *   it was (settings, overrides, patched dependencies...);
 * - an importer's or catalog's version that moves is a registry version its
 *   specifier allows;
 * - each dependency a snapshot adds or moves is a registry version of that
 *   package, which the lockfile resolves, returned in `edges` to be checked
 *   against its dependent's manifest on the registry;
 * - a direct dependency it adds, or one it moves to anything but a plain
 *   range (or the catalog) and a plain version, is a problem;
 * - every package is resolved from the registry by integrity, and each one
 *   added or changed is to be checked there.
 */
export function lockfileChange(baseText, headText) {
  // What a frozen install would trust that the check can't hold to the
  // registry blocks (ADR 0031, decision 4): a layout it can't read, a
  // section of settings, a package or a dependency not from the registry.
  const layout = layoutProblems(headText)
  if (layout.length) return { toCheck: [], edges: [], problems: [], blocked: layout.map((p) => `not in pnpm's layout: ${p}`) }
  const problems = []
  const blocked = []
  const a = sections(baseText)
  const b = sections(headText)
  const free = new Set(["importers", "catalogs", "packages", "snapshots"])
  // overrides is a flat map pnpm may write in another order: compared as a set.
  const same = (name) => (name === "overrides" ? sortedLines(a[name]) === sortedLines(b[name]) : a[name] === b[name])
  for (const name of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (!free.has(name) && !same(name)) (name === "overrides" ? problems : blocked).push(`its ${name} section changes`)
  }
  const catalogs = directEntries(b.catalogs)
  for (const section of ["importers", "catalogs"]) {
    const from = directEntries(a[section])
    const to = section === "catalogs" ? catalogs : directEntries(b[section])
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
      // name; the version itself only to a registry version, which its
      // specifier allows: a plain range, or `catalog:` whose entry gives
      // the same version. Nothing else (`workspace:`, `link:`, `npm:`...)
      // may move to a registry version.
      const version = (entry.version ?? "").replace(/\(.*$/, "")
      const moved = version !== (was.version ?? "").replace(/\(.*$/, "") || was.specifier !== entry.specifier
      if (!moved) continue
      const catalog = /^catalog:(.*)$/.exec(entry.specifier ?? "")
      if (!PLAIN_VERSION.test(version)) {
        blocked.push(`${section}: ${id} resolves to ${version}, not a registry version`)
      } else if (isPlainRange(entry.specifier)) {
        if (!satisfies(version, entry.specifier)) problems.push(`${section}: ${id} resolves to ${version}, which ${entry.specifier} doesn't allow`)
      } else if (catalog && section === "importers") {
        const name = id.split(" ").slice(2).join(" ")
        const listed = (catalogs[`${catalog[1] || "default"} ${name}`]?.version ?? "").replace(/\(.*$/, "")
        if (listed !== version) problems.push(`${section}: ${id} resolves to ${version}, not its catalog's ${listed || "entry"}`)
      } else {
        problems.push(`${section}: ${id} resolves to ${version} through ${entry.specifier}, which can't move to a registry version`)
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
      blocked.push(`packages: ${key} isn't resolved from the registry by integrity`)
      continue
    }
    const was = from[key]?.split("\n").find((l) => l.startsWith("resolution:"))
    if (was !== resolution) toCheck.push({ name, version, integrity })
  }
  // The graph: each dependency a snapshot adds or moves is the package of
  // that name (no alias, link or file), at a version the lockfile resolves,
  // and is checked against what the registry says its dependent declares.
  const graphFrom = snapshotEntries(a.snapshots)
  const graphTo = snapshotEntries(b.snapshots)
  // The workspace's overrides (a section that can't change here): a
  // dependency they cover may resolve to what they say instead of what its
  // dependent declares. `name`, `name@<range>` or `a>name`: by target name.
  const overrides = {}
  for (const line of (b.overrides ?? "").split("\n").slice(1)) {
    const m = /^ {2}('[^']*'|"[^"]*"|[^:\s][^:]*?):\s*(.+?)\s*$/.exec(line)
    if (!m) continue
    // `a>b`: the last package of the chain; a `>` in a version range isn't one.
    const target = unquote(m[1]).split(/(?<![@\s<>=|])>(?![=\s])/).at(-1)
    const name = target.startsWith("@") ? target.replace(/^(@[^@/]+\/[^@]+)@.*$/, "$1") : target.replace(/@.*$/, "")
    ;(overrides[name] ??= []).push(unquote(m[2]))
  }
  // The base's snapshots by key without peers, for one looked up by its
  // version alone (a linear pass, whatever the lockfile's size).
  const byVersion = new Map()
  for (const k of Object.keys(graphFrom)) {
    const bare = k.replace(/\(.*$/, "")
    if (!byVersion.has(bare)) byVersion.set(bare, [])
    byVersion.get(bare).push(graphFrom[k])
  }
  const edges = []
  for (const [key, deps] of Object.entries(graphTo)) {
    const [parent, rest] = splitKey(key)
    const parentVersion = rest.replace(/\(.*$/, "")
    for (const [dep, value] of Object.entries(deps)) {
      // Unchanged but for its peers, which are snapshots of their own.
      const was = graphFrom[key]?.[dep] ?? byVersion.get(key.replace(/\(.*$/, ""))?.find((d) => d[dep] !== undefined)?.[dep]
      if (was !== undefined && was.replace(/\(.*$/, "") === value.replace(/\(.*$/, "")) continue
      const version = value.replace(/\(.*$/, "")
      if (!PLAIN_VERSION.test(version)) {
        blocked.push(`snapshots: ${key} depends on ${dep} as ${value}, not a registry version of it`)
        continue
      }
      if (!(`${dep}@${version}` in to)) blocked.push(`snapshots: ${key} depends on ${dep}@${version}, which packages doesn't resolve`)
      if (!PLAIN_VERSION.test(parentVersion)) blocked.push(`snapshots: ${key} isn't a registry version`)
      else edges.push({ parent, parentVersion, dep, version, overrides: overrides[dep] ?? [] })
    }
  }
  return { toCheck, edges, problems, blocked }
}

/**
 * Each package against the registry: its integrity is the registry's, and it
 * was published at least `minAgeMinutes` before `now`. `lookup(name)` gives
 * the registry's document for the package (`versions`, `time`), or throws.
 */
export async function checkRegistry(packages, { lookup, minAgeMinutes, now = Date.now(), edges = [] }) {
  const problems = []
  if (!Number.isFinite(minAgeMinutes) || minAgeMinutes <= 0) return ["the base sets no minimumReleaseAge"]
  // Each dependency the graph adds or moves, against what the registry says
  // its dependent declares (dependencies, optional or peer), and its range.
  // A peer named only in peerDependenciesMeta, as optional, is one of any
  // version, as npm and pnpm read it (sharp's @types/node).
  for (const { parent, parentVersion, dep, version, overrides = [] } of edges) {
    if (overrides.some((range) => satisfies(version, range))) continue
    let doc
    try {
      doc = await lookup(parent)
    } catch (e) {
      problems.push(`${parent}: the registry couldn't be read (${e.message})`)
      continue
    }
    const manifest = doc?.versions?.[parentVersion] ?? {}
    const range =
      manifest.dependencies?.[dep] ??
      manifest.optionalDependencies?.[dep] ??
      manifest.peerDependencies?.[dep] ??
      (manifest.peerDependenciesMeta?.[dep]?.optional === true ? "*" : undefined)
    if (range === undefined) problems.push(`${parent}@${parentVersion}: doesn't declare ${dep} on the registry`)
    else if (!satisfies(version, range)) problems.push(`${parent}@${parentVersion}: declares ${dep} as ${range}, which ${version} doesn't satisfy`)
  }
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
