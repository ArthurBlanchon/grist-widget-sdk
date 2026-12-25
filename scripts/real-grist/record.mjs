#!/usr/bin/env node
// Records what a real Grist does with a hard document (record/document.mjs):
// what a widget reads of each cell, each way it can, and what Grist stores and
// sends back of each value a widget writes. The recording is committed, and
// the SDK's tests (packages/core/tests/recording/) judge the emulator and the
// SDK on it at every pull request, with no Grist.
//
//   node scripts/real-grist/record.mjs           # writes packages/core/tests/recording/recording.json
//   node scripts/real-grist/record.mjs --check   # writes nothing; prints what differs, exit 1
//
// Needs Docker and Chromium. The Grist is the image create-grist-widget pins,
// or GRIST_IMAGE. The widget's user is a visitor who may edit the document, not
// its owner, so the access rules hide cells from it; the widget reads through
// the copy of the plugin API every catalog widget ships.

import { execFileSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import http from "node:http"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { chromium } from "playwright"

import { apiKey, firstWorkspace, gristApi, startGrist, stopGrist } from "../../packages/create-grist-widget/src/grist-local.mjs"
import { pinnedPluginApi } from "../../packages/create-grist-widget/src/plugin-api.mjs"
import { DOORS, WAYS, onlyParticular } from "../../packages/core/tests/recording/notation.mjs"
import { COLUMNS, FRENCH, HELPERS, MAPPED, PEOPLE, VALUES, WRITTEN } from "./record/document.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
const RECORDING = path.join(root, "packages/core/tests/recording/recording.json")
const CONTAINER = "grist-record"
const PORT = 8596
const TABLE = "Hard"
/** A table no access rule is about: Grist refuses an upsert wherever a rule hides a cell. */
const OPEN_TABLE = "Open"
const NOT_OWNER = "user.Access != OWNER"

// ---------------------------------------------------------------------------
// The document
// ---------------------------------------------------------------------------

/** Each column's cells, by the row they are on: `[[name, value]…]`, the hidden one last. */
const cellsOf = (column) => Object.entries(column.cells ?? column.formula)
const LAST_READ_ROW = Math.max(...Object.values(COLUMNS).map((c) => cellsOf(c).length)) + 1
const HIDDEN = "hidden by the access rules"
/** `{ case name: row id }`: the hidden cell is on the last row, whatever the column. */
const rowsOf = (column) => ({ ...Object.fromEntries(cellsOf(column).map(([name], i) => [name, i + 1])), [HIDDEN]: LAST_READ_ROW })

function pythonFormula(cases) {
  const line = (python) => (python.startsWith("raise ") ? python : `return ${python}`)
  const [first] = Object.values(cases)
  return [...Object.values(cases).map((python, i) => `if $id == ${i + 1}: ${line(python)}`), `if $id == ${LAST_READ_ROW}: ${line(first)}`].join("\n")
}

/** Makes the document, with a page for each widget; `widgetUrl(name)` is where they are. */
async function makeDocument(api, widgetUrl) {
  const docId = await api("POST", `/api/workspaces/${await firstWorkspace(api)}/docs`, { name: "recording" })
  const apply = (actions) => api("POST", `/api/docs/${docId}/apply?noparse=1`, actions)
  const sql = async (q) => (await api("GET", `/api/docs/${docId}/sql?q=${encodeURIComponent(q)}`)).records.map((r) => r.fields)

  const form = new FormData()
  for (const name of ["one.txt", "two.txt"]) form.append("upload", new Blob([name]), name)
  await api("POST", `/api/docs/${docId}/attachments`, form)

  const data = (id, type, more = {}) => ({ id, type, isFormula: false, formula: "", ...more })
  await apply([
    ["AddTable", "People", Object.entries(PEOPLE.columns).map(([id, type]) => data(id, type))],
    ["BulkAddRecord", "People", PEOPLE.rows.Name.map((_, i) => i + 1), PEOPLE.rows],
    [
      "AddTable",
      TABLE,
      [
        ...Object.entries(COLUMNS).map(([id, c]) =>
          data(id, c.type, {
            ...(c.widgetOptions ? { widgetOptions: JSON.stringify(c.widgetOptions) } : {}),
            ...(c.formula ? { isFormula: true, formula: pythonFormula(c.formula) } : {}),
          })
        ),
        data("Locked", "Text"),
        ...Object.entries(HELPERS).map(([id, { type }]) => data(id, type)),
      ],
    ],
    ["AddTable", OPEN_TABLE, [data("Name", "Text"), data("Count", "Int")]],
  ])
  // The empty table a new document has, or doesn't, by the version of Grist.
  if ((await sql("select id from _grist_Tables where tableId = 'Table1'")).length) await apply([["RemoveTable", "Table1"]])
  const columns = await sql("select c.id, c.colId, t.tableId from _grist_Tables_column c join _grist_Tables t on c.parentId = t.id")
  const ref = (tableId, colId) => columns.find((c) => c.tableId === tableId && c.colId === colId).id
  await apply(
    Object.entries(COLUMNS)
      .filter(([, c]) => c.shows)
      .flatMap(([id, c]) => [
        ["UpdateRecord", "_grist_Tables_column", ref(TABLE, id), { visibleCol: ref("People", c.shows) }],
        ["SetDisplayFormula", TABLE, null, ref(TABLE, id), `$${id}.${c.shows}`],
      ])
  )

  // A column with fewer cells than another leaves the other rows as they are made.
  const row = (i) => ({
    ...Object.fromEntries(Object.entries(HELPERS).map(([id, { value }]) => [id, value])),
    Hidden: i === LAST_READ_ROW,
    ...Object.fromEntries(
      Object.entries(COLUMNS)
        .filter(([, c]) => c.cells)
        .flatMap(([id, c]) => {
          const cell = cellsOf(c)[i === LAST_READ_ROW ? 0 : i - 1]
          return cell ? [[id, cell[1]]] : []
        })
    ),
  })
  await apply(Array.from({ length: LAST_READ_ROW }, (_, i) => ["AddRecord", TABLE, i + 1, row(i + 1)]))

  const rule = (n, tableId, colIds, aclFormula, permissionsText) => [
    ["AddRecord", "_grist_ACLResources", -n, { tableId, colIds }],
    ["AddRecord", "_grist_ACLRules", null, { resource: -n, aclFormula, permissionsText }],
  ]
  await apply([
    ...rule(1, TABLE, Object.keys(COLUMNS).join(","), `rec.Hidden and ${NOT_OWNER}`, "-R"),
    ...rule(2, TABLE, "Locked", NOT_OWNER, "-U"),
    ...rule(3, "People", "Name", `rec.Rank == 5 and ${NOT_OWNER}`, "-R"),
    ...rule(4, "People", "Secret", NOT_OWNER, "-R"),
    ...rule(5, "People", "*", `rec.Rank == 4 and ${NOT_OWNER}`, "-R"),
  ])

  const tables = await sql("select id, tableId from _grist_Tables")
  const mapping = Object.fromEntries(MAPPED.map(({ name, to }) => [name, Array.isArray(to) ? to.map((c) => ref(TABLE, c)) : to && ref(TABLE, to)]))
  const pages = {}
  for (const [name, { access, table = TABLE }] of Object.entries(WIDGETS)) {
    const tableRef = tables.find((t) => t.tableId === table).id
    const { retValues } = await apply([["CreateViewSection", tableRef, 0, "custom", null, null]])
    const customView = { mode: "url", url: widgetUrl(name), access, columnsMapping: name === "mapped" ? mapping : null, renderAfterReady: false }
    await apply([["UpdateRecord", "_grist_Views_section", retValues[0].sectionRef, { options: JSON.stringify({ customView: JSON.stringify(customView) }) }]])
    pages[name] = `/doc/${docId}/p/${retValues[0].viewRef}`
  }
  /** Who may open the document with its link, besides its owner: "editors" or "viewers". */
  const share = (role) => api("PATCH", `/api/docs/${docId}/access`, { delta: { users: { "everyone@getgrist.com": role } } })
  return { apply, share, pages }
}

// ---------------------------------------------------------------------------
// What the widgets are served, and the browser
// ---------------------------------------------------------------------------

/** The widgets, by name: their table, the access each is granted, and what its page is told. */
const WIDGETS = {
  reads: { access: "full", ready: { requiredAccess: "full" }, listens: true },
  writes: { access: "full", ready: { requiredAccess: "full" } },
  mapped: { access: "full", ready: { requiredAccess: "full", columns: MAPPED.map(({ to: _, ...declared }) => declared) } },
  open: { table: OPEN_TABLE, access: "full", ready: { requiredAccess: "full" } },
  "table-only": { access: "read table", ready: { requiredAccess: "read table" } },
}

function serveWidget() {
  const files = {
    "/plugin-api.js": pinnedPluginApi().bytes,
    "/widget.mjs": readFileSync(path.join(root, "scripts/real-grist/record/widget.mjs")),
    "/notation.mjs": readFileSync(path.join(path.dirname(RECORDING), "notation.mjs")),
  }
  const page = (told) =>
    `<!doctype html><script src="/plugin-api.js"></script><script>const told = ${JSON.stringify(told)}</script><script type="module" src="/widget.mjs"></script>`
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const { pathname } = new URL(req.url, "http://x")
      res.writeHead(200, { "Content-Type": pathname in files ? "text/javascript" : "text/html" })
      res.end(files[pathname] ?? page(WIDGETS[pathname.slice(1)] ?? {}))
    })
    server.listen(0, "127.0.0.1", () => resolve(server))
  })
}

/**
 * Opens a widget's page and gives its frame once `ready` holds in it: Grist
 * loads a widget a second time after it declares columns, so a frame found
 * early may go.
 */
async function open(context, url, widgetUrl, ready = () => Boolean(window.call)) {
  const tab = await context.newPage()
  await tab.goto(url)
  for (let i = 0; i < 300; i++) {
    const frame = tab.frames().find((f) => f.url().startsWith(widgetUrl))
    if (await frame?.evaluate(ready).catch(() => false)) return frame
    await tab.waitForTimeout(100)
  }
  throw new Error(`${widgetUrl} isn't ready after 30 s`)
}

// ---------------------------------------------------------------------------
// The recording
// ---------------------------------------------------------------------------

/** `(tableId, colIds) => columns`, from Grist's own tables as the widget reads them. */
function columnsRecorded(tables, columns) {
  const row = (table, i) => Object.fromEntries(Object.entries(table).map(([key, list]) => [key, list[i]]))
  const all = columns.id.map((_, i) => row(columns, i))
  const tableId = Object.fromEntries(tables.id.map((id, i) => [id, tables.tableId[i]]))
  return (name, wanted) =>
    Object.fromEntries(
      all
        .filter((c) => tableId[c.parentId] === name && wanted.includes(c.colId))
        .map((c) => [
          c.colId,
          {
            type: c.type,
            ...(c.isFormula ? { formula: true } : {}),
            ...(c.widgetOptions ? { widgetOptions: JSON.parse(c.widgetOptions) } : {}),
            ...(c.visibleCol ? { shows: all.find((v) => v.id === c.visibleCol)?.colId ?? null } : {}),
          },
        ])
    )
}

/** Folds what each function gave: one value a way, and a line of its own for a function that gives another. */
function foldReads(reads, col, rowId) {
  const cell = {}
  for (const way of Object.keys(WAYS)) {
    const [[, first], ...others] = Object.entries(reads[way]).map(([by, cells]) => [by, cells[col]?.[rowId]])
    cell[way] = first === undefined ? { $undefined: true } : first
    for (const [by, value] of others) if (!same(value, first)) cell[`${way} by ${by}`] = value === undefined ? { $undefined: true } : value
  }
  return onlyParticular(cell)
}

/**
 * Grist reads a text with a day but no year ("12", "4.5") in a date as one of
 * the current month or year: the recording says so, not the date, which would
 * change with the day it is made.
 */
const changesWithTheDay = (col, value, door) =>
  door === "parsed" && col.startsWith("Date") && typeof value === "string" && /^\D*\d{1,2}(\D+\d{1,2})?\D*$/.test(value)
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
/** What Grist tells a widget in its address: the document's language, time zone, currency. */
const query = (frame) => Object.fromEntries([...new URL(frame.url()).searchParams].sort())

/**
 * Writes rows of cells, `{ id, door, cells: { column: value } }`, and gives for
 * each cell what Grist stored and, where it differs, what the widget reads
 * back; or why Grist refused it.
 */
async function write(widget, rows) {
  const refused = await widget.evaluate(([table, list]) => window.write(table, list), [TABLE, rows])
  const stored = await widget.evaluate((table) => window.fetchTable(table), TABLE)
  const read = (await widget.evaluate((options) => window.call("fetchSelectedTable", options), WAYS.decodedIds.options)).gives
  return rows.map(({ id, cells }) =>
    Object.fromEntries(
      Object.keys(cells).map((col) => {
        if (refused[id]?.[col] !== undefined) return [col, { refused: refused[id][col] }]
        // Python's address of an object is this run's.
        const at = (table) => JSON.parse(JSON.stringify(table[col][table.id.indexOf(id)]).replace(/ at 0x[0-9a-f]+>/g, " at 0x…>"))
        const cell = { stored: at(stored), read: at(read) }
        return [col, same(cell.stored, cell.read) ? { stored: cell.stored } : cell]
      })
    )
  )
}

async function record(gristUrl) {
  const api = gristApi(gristUrl, await apiKey(gristUrl))
  const server = await serveWidget()
  const origin = `http://127.0.0.1:${server.address().port}`
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
  try {
    const { apply, share, pages } = await makeDocument(api, (name) => `${origin}/${name}`)
    const visitor = await browser.newContext({ locale: "en-US", timezoneId: "UTC" })
    const widgetOf = (name, ready) => open(visitor, gristUrl + pages[name], `${origin}/${name}`, ready)

    // Reads.
    await share("editors")
    const widget = await widgetOf("reads")
    const readRows = Array.from({ length: LAST_READ_ROW }, (_, i) => i + 1)
    const reads = await widget.evaluate(([table, rows]) => window.readSection(table, rows), [TABLE, readRows])
    const people = await widget.evaluate(() => window.fetchTable("People"))
    const columnsOf = columnsRecorded(
      await widget.evaluate(() => window.fetchTable("_grist_Tables")),
      await widget.evaluate(() => window.fetchTable("_grist_Tables_column"))
    )

    // Declared columns.
    const mapped = await widgetOf("mapped", async () => Boolean((await window.mappings()).mappings))
    const { mappings, received } = await mapped.evaluate(() => window.mappings())

    // Writes: a row for each value and each door it goes through.
    const writer = await widgetOf("writes")
    const call = (frame, ...args) => frame.evaluate((a) => window.call(...a), args)
    const doors = Object.keys(DOORS)
    const rows = VALUES.flatMap((value) =>
      doors.map((door) => ({ door, cells: Object.fromEntries(WRITTEN.filter((col) => !changesWithTheDay(col, value, door)).map((col) => [col, value])) }))
    ).map((row, i) => ({ id: LAST_READ_ROW + 1 + i, ...row }))
    const newRow = rows.at(-1).id + 1
    await call(writer, "docApi.applyUserActions", [["BulkAddRecord", TABLE, [...rows.map((r) => r.id), newRow], {}]])
    const outcomes = await write(writer, rows)
    const written = Object.fromEntries(
      WRITTEN.map((col) => [
        col,
        VALUES.map((value, v) => {
          const [applied, updated, parsed = { changesWithTheDay: true }] = doors.map((_, d) => outcomes[doors.length * v + d][col])
          return {
            write: value,
            ...applied,
            ...(same(updated, applied) ? {} : { update: updated }),
            ...(same(parsed, updated) ? {} : { parsed }),
          }
        }),
      ])
    )
    const stored = await writer.evaluate((table) => window.fetchTable(table), TABLE)
    const newCells = Object.fromEntries(WRITTEN.map((col) => [col, stored[col][stored.id.indexOf(newRow)]]))

    // What Grist answers to a call, or why it refuses.
    const tableOnly = await widgetOf("table-only")
    const free = await widgetOf("open")
    const update = (id, fields, table = TABLE) => ["UpdateRecord", table, id, fields]
    const ask = async (who, frame, name, ...args) => {
      const answer = await call(frame, name, ...args)
      // An action's number and hash are this run's.
      if (answer.gives?.actionHash) answer.gives = { retValues: answer.gives.retValues }
      return { as: who, call: [name, ...args], ...answer }
    }
    const calls = []
    for (const [who, frame, name, ...args] of [
      ["editor", writer, "docApi.applyUserActions", [update(1, { Nowhere: "x" })]],
      ["editor", writer, "docApi.applyUserActions", [update(9999, { Text: "x" })]],
      ["editor", writer, "docApi.applyUserActions", [update(1, { Text: "x" }, "Nowhere")]],
      ["editor", writer, "docApi.applyUserActions", [update(1, { Formula: "x" })]],
      ["editor", writer, "docApi.applyUserActions", [update(1, { Locked: "x" })]],
      ["editor", writer, "docApi.applyUserActions", [["RemoveRecord", TABLE, 9999]]],
      ["editor", writer, "docApi.applyUserActions", [["NoSuchAction", TABLE, 1]]],
      ["editor", writer, "selectedTable.update", { id: 1, fields: { Nowhere: "x" } }],
      ["editor", writer, "selectedTable.update", { id: 9999, fields: { Text: "x" } }],
      ["editor", writer, "selectedTable.update", { id: 1, fields: {} }],
      ["editor", writer, "selectedTable.update", [{ id: 1, fields: { Text: "x" } }, { id: 2, fields: { Int: 1 } }]],
      ["editor", writer, "selectedTable.create", { fields: { Text: "created" } }],
      ["editor", writer, "selectedTable.create", { fields: { Nowhere: "x" } }],
      ["editor", writer, "selectedTable.upsert", { require: { Text: "created" }, fields: { Int: 1 } }],
      ["editor", free, "selectedTable.create", [{ fields: { Name: "a" } }, { fields: { Count: 2 } }, {}]],
      ["editor", free, "selectedTable.upsert", { require: { Name: "a" }, fields: { Count: 1 } }],
      ["editor", free, "selectedTable.upsert", { require: { Name: "b" }, fields: { Count: 3 } }],
      ["editor", free, "selectedTable.upsert", { require: { Name: "" }, fields: { Count: 4 } }, { onMany: "all" }],
      ["editor", free, "selectedTable.upsert", { require: { Name: "c" }, fields: { Count: 5 } }, { add: false }],
      ["editor", free, "selectedTable.upsert", { require: {}, fields: { Count: 6 } }],
      ["editor", free, "docApi.fetchTable", OPEN_TABLE],
      ["editor", writer, "selectedTable.destroy", 9999],
      ["editor", writer, "docApi.fetchTable", "Nowhere"],
      ["editor", writer, "fetchSelectedRecord", 9999],
      ["editor, access to the table only", tableOnly, "docApi.applyUserActions", [update(1, { Text: "x" })]],
      ["editor, access to the table only", tableOnly, "docApi.fetchTable", TABLE],
      ["editor, access to the table only", tableOnly, "docApi.listTables"],
      ["editor, access to the table only", tableOnly, "docApi.getAccessToken", {}],
    ]) {
      calls.push(await ask(who, frame, name, ...args))
    }
    await share("viewers")
    const viewer = await widgetOf("writes")
    calls.push(await ask("viewer", viewer, "docApi.applyUserActions", [update(1, { Text: "x" })]))
    calls.push(await ask("viewer", viewer, "selectedTable.update", { id: 1, fields: { Text: "x" } }))

    // The same document in French: what `parseStrings` makes of the text a person types.
    const urls = { "en-US, as an editor": query(widget), "en-US, as a viewer": query(viewer) }
    await share("editors")
    await apply([["UpdateRecord", "_grist_DocInfo", 1, { documentSettings: JSON.stringify(FRENCH.settings) }]])
    const french = await widgetOf("writes")
    urls["fr-FR, as an editor"] = query(french)
    const typed = Object.entries(FRENCH.writes)
    const longest = Math.max(...typed.map(([, values]) => values.length))
    const frenchOutcomes = await write(
      french,
      Array.from({ length: longest }, (_, i) => ({
        id: rows[i].id,
        door: "parsed",
        cells: Object.fromEntries(typed.flatMap(([col, values]) => (i in values ? [[col, values[i]]] : []))),
      }))
    )
    const writtenInFrench = Object.fromEntries(
      typed.map(([col, values]) => [col, values.map((value, i) => ({ write: value, parsed: frenchOutcomes[i][col] }))])
    )

    const cells = Object.fromEntries(
      Object.entries(COLUMNS).map(([col, column]) => [
        col,
        Object.fromEntries(Object.entries(rowsOf(column)).map(([name, id]) => [name, foldReads(reads, col, id)])),
      ])
    )
    return {
      about: "What a real Grist answers a widget, recorded by scripts/real-grist/record.mjs: don't edit it. notation.mjs says how it is written.",
      grist: gristVersion(),
      urls,
      tables: {
        People: {
          columns: columnsOf("People", Object.keys(PEOPLE.columns)),
          rows: people.id.map((id, i) => ({ id, ...Object.fromEntries(Object.keys(PEOPLE.columns).flatMap((c) => (c in people ? [[c, people[c][i]]] : []))) })),
        },
      },
      columns: columnsOf(TABLE, Object.keys(COLUMNS)),
      reads: cells,
      newRow: newCells,
      writes: written,
      writesInFrench: writtenInFrench,
      mappings: { declared: MAPPED.map(({ to, ...declared }) => ({ ...declared, to, given: mappings[declared.name] ?? null })), received },
      calls,
    }
  } finally {
    await browser.close()
    server.close()
  }
}

/** The version of the Grist that runs. */
const gristVersion = () =>
  execFileSync("docker", ["exec", CONTAINER, "node", "-p", "require('/grist/package.json').version"], { encoding: "utf8" }).trim()

/** JSON with a line for each cell: objects and lists open down to `depth`, what is deeper on one line. */
function print(value, depth = 3, indent = "") {
  if (depth === 0 || value === null || typeof value !== "object") return JSON.stringify(value)
  const inner = `${indent}  `
  const [open, close, items] = Array.isArray(value)
    ? ["[", "]", value.map((v) => print(v, 0))]
    : ["{", "}", Object.entries(value).map(([k, v]) => `${JSON.stringify(k)}: ${print(v, depth - 1, inner)}`)]
  return items.length ? `${open}\n${items.map((i) => inner + i).join(",\n")}\n${indent}${close}` : open + close
}

const url = await startGrist({ container: CONTAINER, port: PORT })
let recorded
try {
  recorded = `${print(await record(url))}\n`
} finally {
  stopGrist(CONTAINER)
}
if (!process.argv.includes("--check")) {
  writeFileSync(RECORDING, recorded)
  console.log(`recorded Grist ${JSON.parse(recorded).grist} in ${path.relative(root, RECORDING)}`)
} else {
  // The version is said, not compared: a new Grist that answers the same is no news.
  const unversioned = (text) => text.replace(/^ {2}"grist": .*\n/m, "")
  const dir = mkdtempSync(path.join(tmpdir(), "grist-record-"))
  try {
    for (const [name, text] of [["committed", readFileSync(RECORDING, "utf8")], ["real-grist", recorded]]) writeFileSync(path.join(dir, name), unversioned(text))
    // Each hunk names the column it is in.
    execFileSync("diff", ["--unified=0", "--show-function-line=[[{]$", "committed", "real-grist"], { cwd: dir, encoding: "utf8" })
    console.log(`Grist ${JSON.parse(recorded).grist} answers as the recording says`)
  } catch (error) {
    if (error.status !== 1) throw error
    console.log(error.stdout.trim())
    process.exitCode = 1
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
