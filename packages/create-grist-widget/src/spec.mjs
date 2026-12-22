// A widget's SPEC.md against its tests and its declaration: what
// `create-grist-widget spec` checks in a widget's repository, and what the
// catalog's own check (scripts/widgets/check-widgets.mjs) builds on.
//
// The spec is the widget's contract, written before its code:
//
// - acceptance criteria `- **AC-1** …`, each named by a test
//   (`it("AC-1 …")`, or `it("AC-1, AC-3 …")`), or said to have none, with
//   where its proof is: `(no test: <why>; proof: <where>)`;
// - a "Columns" table, the same columns as the declaration's, both ways;
// - `title` and `access` in its front matter, the declaration's;
// - a "Standard criteria" section, when the widget takes them on:
//   `**AC-volume**` there needs a test that calls `expectVolume()`.

import { existsSync, readdirSync, readFileSync } from "node:fs"
import { createRequire } from "node:module"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"

/**
 * `{ data, body }`: `key: value` front matter between `---` lines, and the
 * rest. Read as an editor on Windows saves it too: a byte order mark, CRLF
 * line ends (as `specCsp` reads the same file).
 */
export function parseFrontMatter(raw) {
  const text = String(raw).replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n")
  const m = /^---\n([\s\S]*?)\n---\n?/.exec(text)
  if (!m) return { data: null, body: text }
  const data = {}
  for (const line of m[1].split("\n")) {
    const kv = /^([\w-]+):\s*(.*)$/.exec(line.trim())
    // A value in quotes is the value, as YAML reads it: title: "My Tasks".
    if (kv) data[kv[1]] = kv[2].trim().replace(/^(["'])(.*)\1$/, "$2")
  }
  return { data, body: text.slice(m[0].length) }
}

/** The `## ` headings of a Markdown body. */
export const sections = (body) => [...body.matchAll(/^## (.+)$/gm)].map((m) => m[1].trim())

/** The access levels a widget asks Grist for. */
export const ACCESS = ["none", "read table", "full"]

/** The standard criteria (the catalog's ADR 0018), and the one a test checks in the widget. */
export const STANDARD_CRITERIA = ["AC-volume", "AC-keyboard", "AC-narrow", "AC-readonly"]

/**
 * A test named for `id`, not skipped nor left to do: `it("AC-1 …")` or
 * `test("AC-1 …")` (the same in Vitest), `it.only(…)` but no `it.skip(…)`.
 * One test may name several criteria it proves: `it("AC-1, AC-3 …")`, `it("AC-1 and AC-3 …")`.
 */
export const namesTest = (tests, id) =>
  new RegExp(`\\b(?:it|test)(?:\\.(?!skip\\b|todo\\b|fails\\b)\\w+)?\\(\\s*["'\`](?:AC-[a-z0-9]+\\s*(?:,|and|&)\\s*)*${id}\\b`).test(tests)

/** A spec's criterion item: `- **AC-n** …`, to the next item, a blank line or a heading. */
const CRITERION_ITEM = /^[ \t]*(?:[-*+]|\d+[.)])[ \t]+\*\*(AC-\d+)\*\*([\s\S]*?)(?=\n[ \t]*\n|\n[ \t]*(?:[-*+]|\d+[.)])[ \t]|\n#{1,6}[ \t]|$(?![\s\S]))/gm

/** `(no test: <why>; proof: <where>)`, one level of parentheses allowed inside. */
const NO_TEST = /\(no test:(?:[^()]|\([^()]*\))*?\bproof:\s*(?:[^()\s]|\([^()]*\))(?:[^()]|\([^()]*\))*\)/i

/**
 * The criteria a spec says have no test, with where their proof is:
 * `(no test: <why>; proof: <where>)` in the criterion's own list item.
 */
export function untestedCriteria(spec) {
  const ids = new Set()
  for (const [, id, text] of (spec ?? "").matchAll(CRITERION_ITEM)) if (NO_TEST.test(text)) ids.add(id)
  return ids
}

/** The standard criteria ids (`**AC-volume**`) a spec's "Standard criteria" section lists; null without the section. */
export const standardCriteria = (body) => {
  const section = /^##[ \t]+standard criteria[ \t]*\r?\n([\s\S]*?)(?=^## |(?![\s\S]))/im.exec(body)?.[1]
  return section === undefined ? null : [...new Set([...section.matchAll(/\*\*(AC-[a-z]+)\*\*/g)].map((m) => m[1]))]
}

/** The acceptance criteria ids (`**AC-1**`) a spec lists, in order. */
export const criteria = (body) => [...new Set([...body.matchAll(/\*\*(AC-\d+)\*\*/g)].map((m) => m[1]))]

/** Grist's column types, as a spec's Columns table names them. */
export const GRIST_TYPES = ["Any", "Text", "Numeric", "Int", "Bool", "Date", "DateTime", "Choice", "ChoiceList", "Ref", "RefList", "Attachments"]

/** A type without the table or zone it names: `Ref:People` is a `Ref`, `DateTime:UTC` a `DateTime`. */
const baseType = (type) => type.trim().split(":")[0]

/**
 * A spec's Columns section: its first table, the columns the widget maps
 * (one object per row, keyed by the lower-cased header), and the rest of the
 * section as prose. A later table is prose.
 */
export function columnsSection(body) {
  const text = /^## Columns\n([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(body)?.[1] ?? ""
  const lines = text.split("\n")
  const start = lines.findIndex((l) => l.trim().startsWith("|"))
  if (start === -1) return { header: [], rows: [], prose: text.trim() }
  let end = start
  while (end < lines.length && lines[end].trim().startsWith("|")) end++
  const cells = (l) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim())
  const [header = [], ...rest] = lines
    .slice(start, end)
    .filter((l) => !/^\|\s*:?-/.test(l.trim()))
    .map(cells)
  const keys = header.map((h) => h.toLowerCase())
  const rows = rest.filter((r) => r[0]).map((r) => Object.fromEntries(keys.map((k, i) => [k, r[i] ?? ""])))
  return { header: keys, rows, prose: [...lines.slice(0, start), ...lines.slice(end)].join("\n").trim() }
}

/**
 * One row of the Columns table: its name, the Grist types it takes ("Any"
 * when any), whether it is required, whether it maps several columns
 * ("several columns" in its Type cell), and its use.
 */
export function columnSpec(row) {
  const words = (row.type ?? "").split(/,|\bor\b/).map((t) => t.trim()).filter(Boolean)
  return {
    name: row.column,
    types: [...new Set(words.map(baseType).filter((w) => GRIST_TYPES.includes(w)))],
    required: /^yes\b/i.test(row.required ?? ""),
    multiple: words.some((w) => /^several columns$/i.test(w)),
    use: row.use ?? "",
    unknown: words.filter((w) => !GRIST_TYPES.includes(baseType(w)) && !/^several columns$/i.test(w)),
  }
}

/** The column names the spec's Columns table documents. */
export function specColumns(body) {
  return columnsSection(body).rows.map((r) => r.column)
}

/** Problems in the Columns table itself: its headers, and each row's types. */
export function columnsTableProblems(body) {
  const problems = []
  const table = columnsSection(body)
  if (!table.rows.length) return problems
  for (const h of ["column", "type", "required", "use"]) {
    if (!table.header.includes(h)) problems.push(`SPEC.md: the Columns table has no "${h}" column`)
  }
  for (const col of table.rows.map(columnSpec)) {
    if (!col.types.length) problems.push(`SPEC.md: column ${col.name} names no Grist type (${GRIST_TYPES.join(", ")})`)
    for (const w of col.unknown) problems.push(`SPEC.md: column ${col.name}: "${w}" isn't a Grist type or "several columns"`)
  }
  return problems
}

/** Problems between a spec's acceptance criteria and the widget's tests (their text, joined). */
export function criteriaProblems(body, tests) {
  const problems = []
  const ids = criteria(body)
  if (ids.length === 0) problems.push("SPEC.md: no acceptance criteria (**AC-1** …)")
  const untested = untestedCriteria(body)
  for (const id of ids) {
    if (untested.has(id)) continue
    if (!namesTest(tests, id)) problems.push(`${id}: no test names it (it("${id} …")), nor does the spec say "(no test: <why>; proof: <where>)"`)
  }
  return problems
}

export const NO_STANDARD_SECTION = "SPEC.md: no Standard criteria section"

/**
 * Problems with the standard criteria a spec lists. `required`: the section
 * and its four criteria must be there (the catalog); otherwise a widget
 * answers only for those it lists. AC-volume is the one a test proves.
 */
export function standardProblems(body, tests, { required = false } = {}) {
  const problems = []
  const standard = standardCriteria(body)
  if (!standard) return required ? [NO_STANDARD_SECTION] : problems
  if (required) {
    const missing = STANDARD_CRITERIA.filter((id) => !standard.includes(id))
    if (missing.length) problems.push(`SPEC.md: the Standard criteria section lacks ${missing.join(", ")}`)
  }
  for (const id of standard) {
    if (!STANDARD_CRITERIA.includes(id)) problems.push(`SPEC.md: ${id} isn't a standard criterion (${STANDARD_CRITERIA.join(", ")})`)
  }
  if (required || standard.includes("AC-volume")) {
    if (!namesTest(tests, "AC-volume")) problems.push('AC-volume: no test names it (it("AC-volume …"))')
    else if (!tests.includes("expectVolume(")) problems.push("AC-volume: its test doesn't call expectVolume() (grist-widget-sdk/emulator/testing), which holds the budget")
  }
  return problems
}

/** Problems between the spec's Columns table and the declaration's columns, both ways. */
export function columnProblems(options, body) {
  const problems = []
  const documented = new Map(columnsSection(body).rows.map(columnSpec).map((c) => [c.name, c]))
  const declared = new Set()
  for (const col of options.columns ?? []) {
    const c = typeof col === "string" ? { name: col } : col
    declared.add(c.name)
    const doc = documented.get(c.name)
    if (!doc) {
      problems.push(`column ${c.name}: declared but not in the spec's Columns table`)
      continue
    }
    // The spec names the Grist type; which table a reference points to is the declaration's.
    const types = c.type ? [...new Set(c.type.split(",").map(baseType))] : ["Any"]
    if ([...types].sort().join() !== [...doc.types].sort().join()) {
      problems.push(`column ${c.name}: the spec says ${doc.types.join(", ")}, the declaration ${types.join(", ")}`)
    }
    if (doc.required === Boolean(c.optional)) {
      problems.push(`column ${c.name}: the spec says ${doc.required ? "required" : "optional"}, the declaration ${c.optional ? "optional" : "required"}`)
    }
    if (doc.multiple !== Boolean(c.allowMultiple)) {
      problems.push(`column ${c.name}: the spec says ${doc.multiple ? "several columns" : "one column"}, the declaration ${c.allowMultiple ? "several (allowMultiple)" : "one"}`)
    }
  }
  for (const name of documented.keys()) {
    if (!declared.has(name)) problems.push(`column ${name}: in the spec's Columns table but not declared`)
  }
  return problems
}

/** Problems between the spec's front matter and the declaration: the access asked, the title. */
export function identityProblems({ options, metadata, data }) {
  const problems = []
  const access = options.requiredAccess ?? "read table"
  if (access !== data.access) problems.push(`access: the spec says "${data.access}", the declaration "${access}"`)
  if (metadata.title !== data.title) problems.push(`title: the spec says "${data.title}", the declaration "${metadata.title}"`)
  return problems
}

/** Every file under `dir` whose name `keep`s. */
export function walk(dir, keep, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, e.name)
    if (e.isDirectory()) walk(full, keep, out)
    else if (keep(e.name)) out.push(full)
  }
  return out
}

/** A widget's source files (src/**, .ts, .tsx, .js, .jsx). */
export const srcFilesOf = (dir) => (existsSync(join(dir, "src")) ? walk(join(dir, "src"), (n) => /\.(tsx?|jsx?)$/.test(n)) : [])

/** The text of a widget's tests (src/**, *.test.*), joined. */
export const testsOf = (dir) =>
  srcFilesOf(dir)
    .filter((f) => /\.test\.[tj]sx?$/.test(f))
    .map((f) => readFileSync(f, "utf8"))
    .join("\n")

/**
 * A widget's declaration, imported (not parsed) through its own Vite config:
 * `{ options, metadata }`, or null when src/app/App.tsx exports no `widget`.
 */
export async function loadDeclaration(dir) {
  const require = createRequire(join(dir, "package.json"))
  // A file URL: Node refuses a Windows path (C:\…) as an import specifier.
  const { createServer } = await import(pathToFileURL(require.resolve("vite")).href)
  const server = await createServer({
    configFile: join(dir, "vite.config.ts"),
    root: dir,
    logLevel: "error",
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: "custom",
  })
  try {
    const mod = await server.ssrLoadModule("/src/app/App.tsx")
    if (!mod.widget?.options) return null
    // defineGristWidget keeps the title and description apart from the options.
    return { options: mod.widget.options, metadata: mod.widget.metadata ?? {} }
  } finally {
    await server.close()
  }
}

/** Problems found reading a widget's SPEC.md and tests, without loading its code; `spec` is null when there is none to read. */
export function specStaticProblems(dir) {
  const specPath = join(dir, "SPEC.md")
  if (!existsSync(specPath)) return { problems: ["SPEC.md is missing: write the widget's contract there first (title, access, columns, acceptance criteria)"], spec: null }
  const { data, body } = parseFrontMatter(readFileSync(specPath, "utf8"))
  if (!data) return { problems: ["SPEC.md: no front matter (--- title: …, access: … ---)"], spec: null }
  const problems = []
  if (!data.title) problems.push("SPEC.md: no title")
  if (!ACCESS.includes(data.access)) problems.push(`SPEC.md: access must be one of ${ACCESS.join(", ")}`)
  problems.push(...columnsTableProblems(body))
  const tests = testsOf(dir)
  problems.push(...criteriaProblems(body, tests), ...standardProblems(body, tests))
  return { problems, spec: { data, body } }
}

/** Every problem between a widget's SPEC.md, its tests and its declaration. */
export async function specProblems(dir) {
  const { problems, spec } = specStaticProblems(dir)
  if (!spec) return problems
  const declaration = await loadDeclaration(dir)
  if (!declaration) return [...problems, "src/app/App.tsx: no `widget` declaration (defineGristWidget)"]
  return [...problems, ...identityProblems({ ...declaration, data: spec.data }), ...columnProblems(declaration.options, spec.body)]
}

/** `create-grist-widget spec [<widget dir>...]`: 0 when every spec holds, 1 otherwise. */
export async function runSpec(argv, { log = console.log, error = console.error } = {}) {
  const unknown = argv.find((a) => a.startsWith("-"))
  if (unknown) {
    error(`spec: unknown option ${unknown}`)
    return 2
  }
  const dirs = (argv.length ? argv : ["."]).map((d) => resolve(d))
  let failed = 0
  for (const dir of dirs) {
    const name = dirs.length > 1 ? `${dir}: ` : ""
    const problems = await specProblems(dir)
    if (problems.length) {
      failed++
      error(`✗ ${name}SPEC.md and the widget disagree`)
      for (const p of problems) error(`  - ${p}`)
    } else log(`✓ ${name}SPEC.md: every criterion has its test, and the columns, title and access are the declaration's`)
  }
  return failed ? 1 : 0
}
