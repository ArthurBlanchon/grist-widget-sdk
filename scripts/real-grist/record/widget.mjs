// The recorder's widget, inside Grist: it reads and writes through the plugin
// API alone, and gives back what it got in notation.mjs's notation.
/* global grist, told */
import { WAYS, fromNotation, toNotation } from "./notation.mjs"

const SECTION_WAYS = Object.entries(WAYS).filter(([, way]) => way.options)
/** By way: the last rows `onRecords` gave, and the last record `onRecord` gave. */
const lastRows = {}
const lastRecord = {}
/** Called each time Grist tells the widget something. */
let look = () => {}

if (told.listens) {
  for (const [way, { options }] of SECTION_WAYS) {
    grist.onRecords((rows) => ((lastRows[way] = rows), look()), options)
    grist.onRecord((record) => ((lastRecord[way] = record), look()), options)
  }
}

/** Resolves once `done()` holds. */
const when = (done) => new Promise((resolve) => (look = () => done() && resolve())())

const message = (error) => String(error?.message ?? error)

/** `{ column: { rowId: cell } }` from Grist's columns. */
const byCell = (table) =>
  Object.fromEntries(
    Object.entries(table)
      .filter(([col]) => col !== "id")
      .map(([col, cells]) => [col, Object.fromEntries(cells.map((cell, i) => [table.id[i], toNotation(cell)]))])
  )

/** The same, from rows. */
function rowsByCell(rows) {
  const out = {}
  for (const { id, ...cells } of rows) for (const [col, cell] of Object.entries(cells)) (out[col] ??= {})[id] = toNotation(cell)
  return out
}

Object.assign(window, {
  fetchTable: async (tableId) => toNotation(await grist.docApi.fetchTable(tableId)),

  mappings: async () => ({ mappings: await grist.sectionApi.mappings(), received: Object.keys(await grist.fetchSelectedTable({})).sort() }),

  /** Every cell of the section, each way, by each function that reads it. */
  async readSection(tableId, rowIds) {
    const out = { stored: { fetchTable: byCell(await grist.docApi.fetchTable(tableId)) } }
    for (const [way, { options }] of SECTION_WAYS) {
      const records = []
      for (const id of rowIds) records.push(await grist.fetchSelectedRecord(id, options))
      await when(() => lastRows[way]?.length)
      out[way] = {
        fetchSelectedTable: byCell(await grist.fetchSelectedTable(options)),
        fetchSelectedRecord: rowsByCell(records),
        onRecords: rowsByCell(lastRows[way]),
        onRecord: {},
      }
    }
    for (const id of rowIds) {
      await grist.setCursorPos({ rowId: id })
      await when(() => SECTION_WAYS.every(([way]) => lastRecord[way]?.id === id))
      for (const [way] of SECTION_WAYS) {
        for (const [col, cells] of Object.entries(rowsByCell([lastRecord[way]]))) Object.assign((out[way].onRecord[col] ??= {}), cells)
      }
    }
    return out
  },

  /**
   * Writes rows, each through its `door`: "applyUserActions", "update" (a
   * table's own), "parsed" (the same, with `parseStrings`). Grist refuses an
   * action whole, so a row it refuses is written again a cell at a time.
   * Gives what it refused: `{ row: { column: message } }`.
   */
  async write(tableId, rows) {
    const refused = {}
    const put = (door, id, fields) =>
      door === "applyUserActions"
        ? grist.docApi.applyUserActions([["UpdateRecord", tableId, id, fields]])
        : grist.getTable(tableId).update({ id, fields }, door === "parsed" ? { parseStrings: true } : undefined)
    await Promise.all(
      rows.map(async ({ id, door, cells }) => {
        const fields = fromNotation(cells)
        try {
          await put(door, id, fields)
        } catch {
          for (const [col, value] of Object.entries(fields)) {
            await put(door, id, { [col]: value }).catch((error) => ((refused[id] ??= {})[col] = message(error)))
          }
        }
      })
    )
    return refused
  },

  /** `grist.docApi.fetchTable("T")` as `call("docApi.fetchTable", "T")`: what it gives, or why Grist refuses. */
  async call(name, ...args) {
    const [last, ...path] = name.split(".").reverse()
    const target = path.reverse().reduce((object, key) => object[key], grist)
    try {
      return { gives: toNotation(await target[last](...args)) }
    } catch (error) {
      return { refused: message(error) }
    }
  },
})

grist.ready(told.ready)
