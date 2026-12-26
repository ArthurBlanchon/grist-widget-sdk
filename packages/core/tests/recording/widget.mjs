/**
 * The widget that asks: it reads and writes through the plugin API alone, and
 * gives its answers in notation.mjs's notation. The recorder
 * (scripts/real-grist/record.mjs) runs it in a page inside a real Grist, the
 * tests on the emulator's `grist`: the same questions to both.
 */
import { DOORS, WAYS, fromNotation, onlyParticular, toNotation } from "./notation.mjs"

const SECTION_WAYS = Object.entries(WAYS).filter(([, way]) => way.options)

/**
 * Grist reads a text with a day but no year ("12", "4.5") in a date as one of
 * the current month or year: the line says so, not the date, which would
 * change with the day it is asked.
 */
const changesWithTheDay = (col, value, door) =>
  door === "parsed" && col.startsWith("Date") && typeof value === "string" && /^\D*\d{1,2}(\D+\d{1,2})?\D*$/.test(value)

const message = (error) => String(error?.message ?? error)
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/** `{ column: { rowId: cell } }`, from Grist's columns or from rows. */
function byCell(table) {
  const rows = Array.isArray(table) ? table : table.id.map((id, i) => Object.fromEntries(Object.entries(table).map(([col, cells]) => [col, cells[i]])))
  const out = {}
  for (const { id, ...cells } of rows) for (const [col, cell] of Object.entries(cells)) (out[col] ??= {})[id] = toNotation(cell)
  return out
}

/** `told.ready`: what the widget says to `grist.ready()`. `told.listens`: whether it reads through `onRecords` and `onRecord` too. */
export function askingWidget(grist, told) {
  /** By way: the last rows `onRecords` gave, and the last record `onRecord` gave. */
  const lastRows = {}
  const lastRecord = {}
  /** Called each time Grist tells the widget something. */
  let look = () => {}
  /** Resolves once `done()` holds. */
  const when = (done) => new Promise((resolve) => (look = () => done() && resolve())())

  if (told.listens) {
    for (const [way, { options }] of SECTION_WAYS) {
      grist.onRecords((rows) => ((lastRows[way] = rows), look()), options)
      grist.onRecord((record) => ((lastRecord[way] = record), look()), options)
    }
  }
  grist.ready(told.ready)

  return {
    fetchTable: async (tableId) => toNotation(await grist.docApi.fetchTable(tableId)),

    mappings: async () => ({ mappings: await grist.sectionApi.mappings(), received: Object.keys(await grist.fetchSelectedTable({})).sort() }),

    /**
     * Every cell of the section, each way: `{ column: { rowId: cell } }`. The
     * functions that read one way agree, or the cell says which gives what:
     * `"decoded by onRecord": …`.
     */
    async readSection(tableId, rowIds) {
      const reads = { stored: { fetchTable: byCell(await grist.docApi.fetchTable(tableId)) } }
      for (const [way, { options }] of SECTION_WAYS) {
        const records = []
        for (const id of rowIds) records.push(await grist.fetchSelectedRecord(id, options))
        await when(() => lastRows[way]?.length)
        reads[way] = {
          fetchSelectedTable: byCell(await grist.fetchSelectedTable(options)),
          fetchSelectedRecord: byCell(records),
          onRecords: byCell(lastRows[way]),
          onRecord: {},
        }
      }
      for (const id of rowIds) {
        await grist.setCursorPos({ rowId: id })
        await when(() => SECTION_WAYS.every(([way]) => lastRecord[way]?.id === id))
        for (const [way] of SECTION_WAYS) {
          for (const [col, cells] of Object.entries(byCell([lastRecord[way]]))) Object.assign((reads[way].onRecord[col] ??= {}), cells)
        }
      }
      const fold = (col, id) => {
        const cell = {}
        for (const way of Object.keys(WAYS)) {
          const given = Object.entries(reads[way]).map(([by, cells]) => [by, cells[col] && id in cells[col] ? cells[col][id] : toNotation(undefined)])
          const [[, first], ...others] = given
          cell[way] = first
          for (const [by, value] of others) if (!same(value, first)) cell[`${way} by ${by}`] = value
        }
        return onlyParticular(cell)
      }
      return Object.fromEntries(
        Object.keys(reads.stored.fetchTable).map((col) => [col, Object.fromEntries(rowIds.map((id) => [id, fold(col, id)]))])
      )
    },

    /** The cells of a row made with none given: `{ column: cell }`. */
    async newRow(tableId, cols) {
      const { retValues } = await grist.docApi.applyUserActions([["AddRecord", tableId, null, {}]])
      const stored = byCell(await grist.docApi.fetchTable(tableId))
      return Object.fromEntries(cols.map((col) => [col, stored[col][retValues[0]]]))
    },

    /**
     * Writes `{ column: values }`, each value in a row of its own through each
     * door, and gives a line for each: `{ write, stored, read, update, parsed }`,
     * what Grist stored of it; what the widget then reads (`decodedIds`), where
     * that differs; and another door's outcome, where it differs from the one
     * before. Or `refused`, Grist's message: it refuses an action whole, so a
     * row it refuses is written again a cell at a time.
     */
    async write(tableId, values, doors = Object.keys(DOORS)) {
      const length = Math.max(...Object.values(values).map((list) => list.length))
      const rows = Array.from({ length }, (_, i) => i).flatMap((i) =>
        doors.map((door) => ({ i, door, cols: Object.keys(values).filter((col) => i < values[col].length) }))
      )
      const { retValues } = await grist.docApi.applyUserActions([["BulkAddRecord", tableId, rows.map(() => null), {}]])
      const put = async (id, door, fields) =>
        door === "applyUserActions"
          ? grist.docApi.applyUserActions([["UpdateRecord", tableId, id, fields]])
          : grist.getTable(tableId).update({ id, fields }, door === "parsed" ? { parseStrings: true } : undefined)
      const refused = {}
      await Promise.all(
        rows.map(async (row, n) => {
          row.id = retValues[0][n]
          const cols = row.cols.filter((col) => !changesWithTheDay(col, values[col][row.i], row.door))
          const fields = Object.fromEntries(cols.map((col) => [col, fromNotation(values[col][row.i])]))
          await put(row.id, row.door, fields).catch(async () => {
            for (const [col, value] of Object.entries(fields)) {
              await put(row.id, row.door, { [col]: value }).catch((error) => (refused[`${row.id} ${col}`] = message(error)))
            }
          })
        })
      )
      const stored = byCell(await grist.docApi.fetchTable(tableId))
      const read = byCell(await grist.fetchSelectedTable(WAYS.decodedIds.options))
      const outcome = (col, { id }) => {
        const why = refused[`${id} ${col}`]
        if (why !== undefined) return { refused: why }
        // Python's address of an object is this run's.
        const at = (cells) => JSON.parse(JSON.stringify(cells[col][id]).replace(/ at 0x[0-9a-f]+>/g, " at 0x…>"))
        const cell = { stored: at(stored), read: at(read) }
        return same(cell.stored, cell.read) ? { stored: cell.stored } : cell
      }
      const line = (col, i) => {
        const out = { write: values[col][i] }
        let before
        for (const row of rows.filter((r) => r.i === i && r.cols.includes(col))) {
          const now = changesWithTheDay(col, out.write, row.door) ? { changesWithTheDay: true } : outcome(col, row)
          if (!same(now, before)) Object.assign(out, row.door === "applyUserActions" ? now : { [row.door]: now })
          before = now
        }
        return out
      }
      return Object.fromEntries(Object.keys(values).map((col) => [col, values[col].map((_, i) => line(col, i))]))
    },

    /** What Grist's token holds on what this person may do, which it documents nowhere (app/at-opening.tsx reads it): never the token itself. */
    async token() {
      const { token } = await grist.docApi.getAccessToken({ readOnly: false })
      try {
        const { readOnly } = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")))
        return { readOnly }
      } catch {
        return { unreadable: true }
      }
    },

    /** `grist.docApi.fetchTable("T")` as `call("docApi.fetchTable", "T")`: what it gives, or why Grist refuses. */
    async call(name, ...args) {
      const [last, ...path] = name.split(".").reverse()
      try {
        const target = path.reverse().reduce((object, key) => object[key], grist)
        const gives = await target[last](...args)
        // An action's number and hash are this run's.
        return { gives: toNotation(gives?.actionHash ? { retValues: gives.retValues } : gives) }
      } catch (error) {
        return { refused: message(error) }
      }
    },
  }
}
