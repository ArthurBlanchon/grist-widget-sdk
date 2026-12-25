/**
 * How the recording (recording.json) writes a JavaScript value: as JSON, and
 * what JSON can't say as `{ "$Name": … }`, its class first. The recorder
 * (scripts/real-grist/record.mjs) runs it inside the widget's page, the tests
 * on what the emulator and the SDK give: one notation, so they compare as text.
 *
 *   a Date               { "$Date": "2026-11-12T00:00:00.000Z" }, with its `timezone` if it carries one
 *   Grist's own objects  { "$GristDate": … }, { "$Reference": { "tableId": "People", "rowId": 1 } }
 *   NaN, undefined       { "$number": "NaN" }, { "$undefined": true }
 */
export function toNotation(value) {
  if (value === undefined) return { $undefined: true }
  if (typeof value === "number") return Number.isFinite(value) ? value : { $number: String(value) }
  if (value === null || typeof value !== "object") return value
  if (Array.isArray(value)) return value.map(toNotation)
  const name = Object.getPrototypeOf(value)?.constructor?.name ?? "Object"
  if (Object.prototype.toString.call(value) === "[object Date]") {
    const iso = Number.isNaN(value.getTime()) ? null : value.toISOString()
    return { [`$${name}`]: iso, ...(value.timezone === undefined ? {} : { timezone: value.timezone }) }
  }
  const own = Object.fromEntries(
    Object.entries(value)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [k, toNotation(v)])
  )
  return name === "Object" ? own : { [`$${name}`]: own }
}

/** The value a notation says: an object of one of Grist's classes is one of a class of that name. */
export function fromNotation(written) {
  if (written === null || typeof written !== "object") return written
  if (Array.isArray(written)) return written.map(fromNotation)
  if ("$undefined" in written) return undefined
  if ("$number" in written) return Number(written.$number)
  const [name = ""] = Object.keys(written)
  if (/^\$(Grist)?Date(Time)?$/.test(name)) {
    const date = new Date(written[name] ?? NaN)
    return written.timezone === undefined ? date : Object.assign(date, { timezone: written.timezone })
  }
  const fields = (of) => Object.fromEntries(Object.entries(of).map(([k, v]) => [k, fromNotation(v)]))
  if (!name.startsWith("$")) return fields(written)
  const className = name.slice(1)
  return Object.assign(new { [className]: class {} }[className](), fields(written[name]))
}

/**
 * The ways a widget reads a cell. `same`: the way it reads like when the
 * recording leaves it out, so a line says only what is particular to a cell.
 */
export const WAYS = {
  /** `docApi.fetchTable(tableId)`: the cell as Grist stores it. */
  stored: { same: null },
  /** The section's rows, with these options: `fetchSelectedTable`, `fetchSelectedRecord`, `onRecords` and `onRecord`. */
  encoded: { same: "stored", options: { keepEncoded: true } },
  /** With no tag from the column's type: a date is its seconds. */
  normal: { same: "encoded", options: { keepEncoded: true, cellFormat: "normal" } },
  encodedIds: { same: "encoded", options: { keepEncoded: true, expandRefs: false } },
  typed: { same: "encodedIds", options: { keepEncoded: true, cellFormat: "typed" } },
  decoded: { same: "encoded", options: { keepEncoded: false } },
  decodedIds: { same: "decoded", options: { keepEncoded: false, expandRefs: false } },
}

/** The ways a widget writes a cell. `same`: as in WAYS, the one it does like when the recording leaves it out. */
export const DOORS = {
  /** `docApi.applyUserActions([["UpdateRecord", …]])`. */
  applyUserActions: { same: null },
  /** `getTable(tableId).update({ id, fields })`, and `selectedTable`'s. */
  update: { same: "applyUserActions" },
  /**
   * The same with `{ parseStrings: true }`: Grist reads the text a person types, by the column and the document's locale.
   * `{ "changesWithTheDay": true }`: it reads "12" in a date as the 12th of the current month, so no answer is recorded.
   */
  parsed: { same: "update" },
}

/** A recorded cell with every way said. */
export function everyWay(cell) {
  const out = {}
  for (const [way, { same }] of Object.entries(WAYS)) out[way] = way in cell ? cell[way] : out[same]
  return out
}

/** The reverse: a way that reads like its `same` one left out. */
export function onlyParticular(cell) {
  return Object.fromEntries(
    Object.entries(cell).filter(([way, value]) => !WAYS[way]?.same || JSON.stringify(value) !== JSON.stringify(cell[WAYS[way].same]))
  )
}
