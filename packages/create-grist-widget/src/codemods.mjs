// `upgrade`'s codemods: rewrite the grist-widget-sdk names a widget's own
// code uses that a release removed, and list by file and line the uses it
// can't rewrite safely (https://gristwidgets.com/docs/cli/upgrading#renamed-sdk-names).
//
// Text rewrites, not a parser: each one is a rename or a call whose meaning
// is the same before and after, and runs only in a file that imports
// grist-widget-sdk. Anything else (a destructured flag, a call with options
// whose meaning changed) is left as it is and reported. Every rewrite is
// idempotent: a migrated file has none of the names left, so a second run
// changes nothing. The widget's typecheck is the check that follows.

import { readdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"

export const RENAMED_NAMES_URL = "https://gristwidgets.com/docs/cli/upgrading#renamed-sdk-names"

/** The user actions that moved from the root entry to grist-widget-sdk/actions (0.6). */
export const MOVED_ACTIONS = [
  "gristAddColumnAction",
  "gristAddRecordAction",
  "gristAddTableAction",
  "gristAddVisibleColumnAction",
  "gristModifyColumnAction",
  "gristRemoveColumnAction",
  "gristRemoveRecordAction",
  "gristRenameColumnAction",
  "gristUpdateRecordAction",
]

const FILES =
  "removed: an Attachments cell holds the list of its files' ids. Read it in w.mappedRecord or a row's cells, and give the list, [...Photos, firstId], " +
  'to w.updateRecord() or w.table. In applyActions() alone, write ["L", ...ids]: a bare list would be stored as an error'
const READ = "removed: readGristCell(raw, type) says what a cell holds, gristCellValue() gives its value and gristCellText() its text"
const WRITE = "removed: give the value to w.updateRecord() or w.table, which store it for its column's type"

/** What to do by hand, for a use the codemods leave in place. */
const MANUAL_HINTS = {
  isAvailable: 'read status instead: "unavailable" outside Grist, "booting" while connecting',
  isReady: 'use status === "ready"',
  fetchSelectedTable: "use fetchRows(): the section's rows, each { id, cells }",
  fetchTable: "use fetchRows(tableId) for rows, fetchRows(tableId, { columnar: true }) for columns",
  fetchTableRows: "use fetchRows(tableId): rows are { id, cells }, in Grist's order",
  useGristContext: "use widget.useGrist() or useGrist()",
  useWidgetMetadata: "remove it: mountGristWidget() sets the page's title and meta tags from the declaration's title and description",
  extractGristAttachmentId: FILES,
  extractGristAttachmentIdsFromCell: FILES,
  gristAttachmentCellValue: FILES,
  gristAttachmentCellValues: FILES,
  mergeGristAttachmentCellValue: FILES,
  GristEncodedAttachmentList: FILES,
  checkGristCell: READ,
  decodeGristValue: READ,
  isGristCellError: `${READ}. An error is cell.kind === "error"`,
  cellText: READ,
  encodeGristCell: WRITE,
  encodeGristValue: WRITE,
  tableDataToRows: "removed: fetchRows(tableId) gives rows, each { id, cells }",
  GristRowRecord: "removed: a row is a GristRow, { id, cells }",
  GristCellCheck: "removed: readGristCell() gives a GristCell",
  GristDecodedValue: "removed: readGristCell() gives a GristCell",
  GristEncodedError: 'removed: a cell in error is a GristCell with kind "error"',
  FetchRowsOptions: "removed: fetchRows(tableId, { columnar: true }) is the one option left",
}

/**
 * Names 0.8 removed from a subpath entry: reported in a file that imports
 * that entry, once each, at its first use.
 */
const ENTRY_HINTS = {
  "grist-widget-sdk/app": {
    entryProps: "removed in 0.8: pass the entry module to mountGristWidget(entry) or smokeTestWidget(entry)",
  },
  "grist-widget-sdk/emulator": {
    resolveMappings: "removed in 0.8: read the widget's mappings with w.mappings",
    enrichEmulatorColumnMetadata: "removed in 0.8: createGristEmulator() completes each column's metadata itself",
  },
}

function entryHints(source, isComment) {
  const lines = source.split("\n")
  const found = []
  for (const [entry, hints] of Object.entries(ENTRY_HINTS)) {
    if (!new RegExp(`from\\s*["']${entry}["']`).test(source)) continue
    for (const [name, hint] of Object.entries(hints)) {
      const index = lines.findIndex((l) => !isComment(l) && new RegExp(`\\b${name}\\b`).test(l))
      if (index >= 0) found.push({ line: index + 1, name, hint })
    }
  }
  return found
}

const PLACEHOLDER = "\u0000grist-widget-sdk/actions\u0000"
const ROOT_IMPORT = /import\s+(type\s+)?\{([^}]*)\}\s*from\s*(["'])grist-widget-sdk\3;?/g

/** `a, b as c, type T` → [{ text, name, local, type }]. */
function specifiers(list) {
  return list
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((text) => {
      const m = /^(type\s+)?([\w$]+)(?:\s+as\s+([\w$]+))?$/.exec(text)
      return m ? { text, type: !!m[1], name: m[2], local: m[3] ?? m[2] } : { text, type: false, name: null, local: null }
    })
}

function formatImport(specs, from, typeOnly, multiline) {
  const parts = specs.map((s) => s.text)
  const head = typeOnly ? "import type" : "import"
  if (multiline) return `${head} {\n${parts.map((p) => `  ${p},`).join("\n")}\n} from "${from}"`
  return `${head} { ${parts.join(", ")} } from "${from}"`
}

/** Moves the user actions to grist-widget-sdk/actions and renames useGristContext in the root import. */
function rewriteImports(text, changes) {
  const actionsImport = /import\s+\{([^}]*)\}\s*from\s*(["'])grist-widget-sdk\/actions\2;?/
  const hasActionsImport = actionsImport.test(text)
  const moved = []
  let renamedContext = false
  let out = text.replace(ROOT_IMPORT, (whole, typeOnly, list) => {
    if (typeOnly) return whole
    const keep = []
    const movedHere = []
    for (const s of specifiers(list)) {
      if (s.name && MOVED_ACTIONS.includes(s.name)) movedHere.push(s)
      else if (s.name === "useGristContext" || s.name === "useGrist") {
        if (s.name === "useGristContext") renamedContext = true
        const text = s.local === "useGristContext" || s.local === "useGrist" ? "useGrist" : `useGrist as ${s.local}`
        if (!keep.some((k) => k.text === text)) keep.push({ ...s, name: "useGrist", text })
      } else keep.push(s)
    }
    if (movedHere.length === 0 && !renamedContext) return whole
    moved.push(...movedHere)
    const multiline = whole.includes("\n")
    const root = keep.length ? formatImport(keep, "grist-widget-sdk", false, multiline) : ""
    // The first import that moves something holds the place of the one actions import.
    if (movedHere.length === 0 || hasActionsImport || moved.length > movedHere.length) return root
    return root ? `${root}\n${PLACEHOLDER}` : PLACEHOLDER
  })
  if (out.includes(PLACEHOLDER)) {
    out = out.replace(PLACEHOLDER, formatImport(moved, "grist-widget-sdk/actions", false, moved.length > 3))
  }
  if (renamedContext) changes.push("useGristContext → useGrist")
  if (moved.length === 0) return out
  changes.push(`${moved.map((s) => s.name).join(", ")}: imported from grist-widget-sdk/actions`)
  if (hasActionsImport) {
    const existing = actionsImport.exec(out)
    const current = specifiers(existing[1])
    const all = [...current, ...moved.filter((m) => !current.some((e) => e.text === m.text))]
    out = out.replace(existing[0], formatImport(all, "grist-widget-sdk/actions", false, existing[0].includes("\n")))
  }
  return out
}

/** The same name twice in one `{ … }` or `[ … ]` (a reader renamed to fetchRows beside it): keep the first. */
function dedupe(text, name) {
  const group = new RegExp(`([{\\[])([^{}\\[\\]]*\\b${name}\\b[^{}\\[\\]]*\\b${name}\\b[^{}\\[\\]]*)([}\\]])`, "g")
  return text.replace(group, (whole, open, inner, close) => {
    const lead = /^\s*/.exec(inner)[0]
    const trail = /\s*$/.exec(inner)[0]
    const separator = /,\s*/.exec(inner)?.[0] ?? ", "
    const seen = new Set()
    const kept = inner
      .trim()
      .split(/\s*,\s*/)
      .filter((item) => item !== name || (!seen.has(item) && seen.add(item)))
    return open + lead + kept.join(separator) + trail + close
  })
}

/** The connection options useGristSchema no longer takes (0.7). */
const SCHEMA_CONNECTION_OPTIONS = ["requiredAccess", "columns", "allowSelectBy", "hasCustomOptions", "onEditOptions"]

/** The text between the parenthesis at `open` and its match (not counting strings' contents). */
function callArguments(text, open) {
  let depth = 0
  let quote = null
  for (let i = open; i < text.length; i++) {
    const c = text[i]
    if (quote) {
      if (c === "\\") i++
      else if (c === quote) quote = null
    } else if (c === '"' || c === "'" || c === "`") quote = c
    else if (c === "(") depth++
    else if (c === ")" && --depth === 0) return text.slice(open + 1, i)
  }
  return text.slice(open + 1)
}

/**
 * Calls that no rename can migrate: useGrist() given options,
 * useGristSchema() given connection options, and renderWithGrist() without
 * the widget's declaration (useGrist() needs the provider since 0.7);
 * mapBack() beside applyActions(), which stores its lists as errors
 * since 0.18.0, and no type says so. `{ line, name, hint }` each.
 */
function callHints(text, isComment) {
  const lines = text.split("\n")
  const lineOf = (index) => text.slice(0, index).split("\n").length
  const found = []
  const calls = /(?<![\w$.])(useGrist|useGristSchema|renderWithGrist)\s*(?:<[^<>()]*>)?\s*\(/g
  if (/\bapplyActions\(/.test(text)) {
    lines.forEach((line, i) => {
      if (!isComment(line) && /\bmapBack\(/.test(line)) found.push({ line: i + 1, name: "mapBack", hint: "give its result to w.table, which stores it for each column's type: applyActions() would store a list as an error" })
    })
  }
  for (const m of text.matchAll(calls)) {
    const line = lineOf(m.index)
    if (isComment(lines[line - 1])) continue
    const args = callArguments(text, m.index + m[0].length - 1).trim()
    const name = m[1]
    if (name === "useGrist" && args) {
      found.push({ line, name, hint: "declare these options with defineGristWidget() and call widget.useGrist(): useGrist() takes no options since 0.7" })
    } else if (name === "useGristSchema") {
      const given = SCHEMA_CONNECTION_OPTIONS.filter((key) => new RegExp(`\\b${key}\\b`).test(args))
      if (given.length) found.push({ line, name, hint: `declare ${given.join(", ")} with defineGristWidget(): useGristSchema() keeps its schema options only` })
    } else if (name === "renderWithGrist" && args && !/\bwidget\b/.test(args)) {
      found.push({ line, name, hint: "pass the widget's declaration, renderWithGrist(<App />, { widget }): without it there is no provider, and useGrist() throws since 0.7" })
    }
  }
  return found
}

/** One file's text, migrated: `{ text, changes, manual }` (`manual`: `{ line, name, hint }`). */
export function migrateSource(source) {
  const changes = []
  if (!/from\s*["']grist-widget-sdk(?:\/[\w/]+)?["']/.test(source)) return { text: source, changes, manual: [] }
  // Code only: a comment that names an old API keeps its wording (the author rewrites it).
  const isComment = (line) => /^\s*(\/\/|\/?\*)/.test(line)
  if (!/from\s*["']grist-widget-sdk["']/.test(source)) {
    const manual = [...callHints(source, isComment), ...entryHints(source, isComment)].sort((a, b) => a.line - b.line)
    return { text: source, changes, manual }
  }
  let text = rewriteImports(source, changes)

  const rename = (pattern, replacement, change) => {
    const next = text
      .split("\n")
      .map((line) => (isComment(line) ? line : line.replace(pattern, replacement)))
      .join("\n")
    if (next !== text) {
      text = next
      if (!changes.includes(change)) changes.push(change)
    }
  }
  rename(/\buseGristContext\b/g, "useGrist", "useGristContext → useGrist")
  // `!w.isReady` / `w.isReady` on a member chain; `!!w.isReady` and destructured flags stay (reported).
  rename(/(?<![!\w$.])!([\w$]+(?:\??\.[\w$]+)*)(\??\.)isReady\b(?!\s*[=:(])/g, '$1$2status !== "ready"', 'isReady → status === "ready"')
  rename(/(?<![!\w$.])([\w$]+(?:\??\.[\w$]+)*)(\??\.)isReady\b(?!\s*[=:(])/g, '$1$2status === "ready"', 'isReady → status === "ready"')
  // A table by columns, as before; the other readers give other rows now, and are reported.
  rename(/\bfetchTable\(([^(),]+)\)/g, "fetchRows($1, { columnar: true })", "fetchTable(id) → fetchRows(id, { columnar: true })")
  // What's left of a reader is its name (a destructured key, a dependency) once every call to it is rewritten.
  const code = text.split("\n").filter((line) => !isComment(line)).join("\n")
  if (!/\bfetchTable\(/.test(code)) rename(/\bfetchTable\b/g, "fetchRows", "fetchTable → fetchRows")
  text = dedupe(text, "fetchRows")

  const manual = []
  const lines = text.split("\n")
  lines.forEach((line, i) => {
    if (isComment(line)) return
    for (const [name, hint] of Object.entries(MANUAL_HINTS)) {
      if (new RegExp(`\\b${name}\\b`).test(line)) manual.push({ line: i + 1, name, hint })
    }
  })
  for (const name of MOVED_ACTIONS) {
    // Imported from the root entry some other way (`import * as sdk`): report it.
    if (new RegExp(`\\.${name}\\b`).test(text)) {
      const line = lines.findIndex((l) => new RegExp(`\\.${name}\\b`).test(l)) + 1
      manual.push({ line, name, hint: 'import it from "grist-widget-sdk/actions"' })
    }
  }
  manual.push(...callHints(text, isComment), ...entryHints(text, isComment))
  manual.sort((a, b) => a.line - b.line)
  return { text, changes, manual }
}

const SOURCE = /\.(tsx?|jsx?)$/
const SKIP_DIRS = new Set(["node_modules", "dist", ".git", "coverage"])

function sources(root, dir) {
  const out = []
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return out
  }
  for (const entry of entries) {
    if (SKIP_DIRS.has(entry.name)) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...sources(root, full))
    else if (SOURCE.test(entry.name)) out.push(path.relative(root, full).split(path.sep).join("/"))
  }
  return out
}

/**
 * Migrates every source file under `src/` but the template's own: `{ rewritten:
 * [{ file, changes }], manual: [{ file, line, name, hint }] }`.
 */
export function runCodemods(cwd, { skip = [] } = {}) {
  const rewritten = []
  const manual = []
  for (const file of sources(cwd, path.join(cwd, "src"))) {
    if (skip.includes(file)) continue
    const full = path.join(cwd, file)
    const before = readFileSync(full, "utf8")
    const result = migrateSource(before)
    if (result.text !== before) {
      writeFileSync(full, result.text)
      rewritten.push({ file, changes: result.changes })
    }
    for (const m of result.manual) manual.push({ file, ...m })
  }
  return { rewritten, manual }
}
