/**
 * A Grist cell, from the value written to it to the value a widget reads:
 *
 *   written --storeCell--> stored --tagCell--> sent --decodeCell--> read
 *
 * A stored cell is in Grist's encoding: a plain value, or a list whose first
 * item says what it is (`["L", …]` a list, `["d", seconds]` a date). It
 * follows grist-core (sandbox/grist/usertypes.py and objtypes.py,
 * app/common/gristTypes.ts, app/plugin/objtypes.ts), and tests/recording/
 * compares it with a real Grist.
 */

/** What the emulator can't answer as Grist would: it says so, and never makes an answer up. */
export function notModelled(what: string): Error {
  return new Error(`Not modelled by the emulator (try it in a real Grist): ${what}`)
}

/** `"DateTime:Europe/Paris"` → `["DateTime", "Europe/Paris"]`. */
export function splitType(type: string | undefined): [base: string, of: string] {
  const [, base, of] = /^([^:]*):?(.*)$/.exec(type ?? "Any")!
  return [base!, of!]
}

const isPlainObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value)

/** With its keys sorted, as Grist sends and the plugin API decodes an object. */
const mapValues = (object: Record<string, unknown>, map: (value: unknown) => unknown) =>
  Object.fromEntries(
    Object.keys(object)
      .sort()
      .map((key) => [key, map(object[key])])
  )

/** Whether a list is a tag with what follows it, not a list that only starts with the same letter (`["C", "D"]`, two choices). */
function isTagged([code, ...rest]: unknown[]): boolean {
  const [first, second] = rest
  switch (code) {
    case "L":
      return true
    case "E":
      return typeof first === "string"
    case "O":
      return rest.length === 1 && isPlainObject(first)
    case "d":
      return rest.length === 1 && typeof first === "number"
    case "D":
      return rest.length === 2 && typeof first === "number" && typeof second === "string"
    case "R":
      return rest.length === 2 && typeof second === "number"
    case "r":
      return rest.length === 2 && Array.isArray(second)
    case "C":
    case "P":
      return rest.length === 0
    case "U":
      return rest.length === 1
  }
  return false
}

// ---------- written --> stored ----------

/** The value as the data engine reads it (objtypes.py, `decode_object`): a list whose first item Grist doesn't know is an error. */
function understood(value: unknown): unknown {
  if (isPlainObject(value)) return asItIs(value)
  if (!Array.isArray(value)) return value
  const [code, first] = value
  if (!isTagged(value)) {
    if (/^[lOdDRrECPU]$/.test(code)) throw notModelled(`a value written as ${JSON.stringify(value)}`)
    return ["E", value.length > 0 ? "KeyError" : "IndexError"]
  }
  switch (code) {
    case "L":
      return ["L", ...value.slice(1).map(understood)]
    case "O":
      return ["O", mapValues(first, understood)]
    case "d":
      return ["d", dayOf(first)]
    case "D":
      return clockOf(value[2]) ? value : ["E", "KeyError"]
  }
  return value
}

/** An object written without its tag: what it holds isn't read as tagged. */
function asItIs(value: unknown): unknown {
  if (Array.isArray(value)) return ["L", ...value.map(asItIs)]
  return isPlainObject(value) ? ["O", mapValues(value, asItIs)] : value
}

const isInt = (value: unknown): value is number => typeof value === "number" && value === (value | 0)

/** A float as Python writes it, in full up to `digits` digits. */
function pythonFloat(value: number, digits: number): string {
  const [figures, exponent] = value.toExponential().split("e") as [string, string]
  const power = Math.abs(Number(exponent))
  return Number(exponent) < -4 || Number(exponent) >= digits ? `${figures}e${exponent[0]}${String(power).padStart(2, "0")}` : String(value)
}

/** Python's `repr()`: how a value reads inside the text of a list or a dict. */
function pythonRepr(value: unknown): string {
  if (typeof value === "number") return isInt(value) || !Number.isInteger(value) || Math.abs(value) >= 1e16 ? pythonFloat(value, 16) : `${value}.0`
  if (typeof value === "string") {
    const quote = value.includes("'") && !value.includes('"') ? '"' : "'"
    const escaped = value.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/\t/g, "\\t")
    return quote + (quote === "'" ? escaped.replace(/'/g, "\\'") : escaped) + quote
  }
  if (Array.isArray(value)) {
    if (value[0] === "L") return `[${value.slice(1).map(pythonRepr).join(", ")}]`
    if (value[0] === "O") return `{${Object.entries(value[1] as object).map(([key, item]) => `${pythonRepr(key)}: ${pythonRepr(item)}`).join(", ")}}`
    if (value[0] === "d" || value[0] === "D") throw notModelled("a date in a list written to a column of text")
  }
  return pythonText(value)
}

/** The classes of Grist's data engine that have no text of their own. */
const PYTHON_CLASSES: Record<string, string> = {
  R: "objtypes.RecordStub",
  r: "objtypes.RecordSetStub",
  U: "objtypes.UnmarshallableValue",
  P: "object",
}

/** Python's `str()`: the text Grist keeps of a value it can't convert to the column's type. */
function pythonText(value: unknown): string {
  if (value === null) return "None"
  if (typeof value === "boolean") return value ? "True" : "False"
  if (typeof value === "string") return value
  if (Array.isArray(value)) {
    const [code, seconds, zone] = value
    if (code === "C") return "CENSORED"
    if (code === "d") return isoDay(seconds)
    if (code === "D") {
      const offset = offsetAt(seconds, zone)
      const local = new Date((seconds + offset) * 1000).toISOString()
      const minutes = Math.abs(offset) / 60
      const pad = (n: number) => String(Math.floor(n)).padStart(2, "0")
      const fraction = local.endsWith(".000Z") ? "" : `${local.slice(19, 23)}000`
      return `${local.slice(0, 10)} ${local.slice(11, 19)}${fraction}${offset < 0 ? "-" : "+"}${pad(minutes / 60)}:${pad(minutes % 60)}`
    }
    // Python says where the object is in memory, which changes each time.
    if (PYTHON_CLASSES[code]) return `<${PYTHON_CLASSES[code]} object at 0x7f0000000000>`
  }
  return pythonRepr(value)
}

const isoDay = (seconds: number) => new Date(seconds * 1000).toISOString().slice(0, 10)

const clocks = new Map<string, Intl.DateTimeFormat | null>()

/** What tells the time in that zone, or null for a zone nobody knows. */
function clockOf(zone: string): Intl.DateTimeFormat | null {
  if (!clocks.has(zone)) {
    let clock: Intl.DateTimeFormat | null = null
    try {
      clock = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" })
    } catch {
      // Not a zone.
    }
    clocks.set(zone, clock)
  }
  return clocks.get(zone)!
}

/** How many seconds ahead of UTC the zone's clock is at that time. A zone nobody knows is UTC, as in Grist. */
function offsetAt(seconds: number, zone: string): number {
  const clock = zone === "UTC" ? null : clockOf(zone)
  if (!clock) return 0
  if (seconds < Date.UTC(1900) / 1000) throw notModelled("a time before 1900 on a clock other than UTC's")
  const whole = Math.floor(seconds)
  const at = Object.fromEntries(clock.formatToParts(whole * 1000).map(({ type, value }) => [type, Number(value)]))
  return Date.UTC(at.year!, at.month! - 1, at.day, at.hour, at.minute, at.second) / 1000 - whole
}

/** The time at which the zone's clock says that. An hour it says twice is the first one, as in Grist. */
function timeAt(fields: number, zone: string): number {
  const [later, sooner] = [offsetAt(fields - 86400, zone), offsetAt(fields + 86400, zone)].sort((a, b) => a - b) as [number, number]
  return fields - (offsetAt(fields - sooner, zone) === sooner || offsetAt(fields - later, zone) !== later ? sooner : later)
}

/** What the iso8601 package Grist reads a date with accepts: a year at least, `YYYY-MM-DD`, a time after a space or a T. */
const ISO_8601 =
  /^(\d{4})(?:(?:-(\d{1,2})|(\d{2})(?!$))(?:(?:-(\d{1,2})|(\d{2}))(?:[ T](\d{2})(?::?(\d{2}))?(?::?(\d{1,2})(?:[.,](\d+))?)?(Z|[-+]\d{2}:?(?:\d{2})?)?)?)?)?$/

/** An ISO date: its fields as if on UTC's clock, in seconds, and its own offset if it says one. */
function readIso(text: string): { fields: number; offset?: number } | undefined {
  const found = ISO_8601.exec(text)
  if (!found) return undefined
  const [, year, dashMonth, bareMonth, dashDay, bareDay, hour = "0", minute = "0", second = "0", fraction = "0", zone] = found
  const month = Number(dashMonth ?? bareMonth ?? 1)
  const day = Number(dashDay ?? bareDay ?? 1)
  const date = new Date(0)
  date.setUTCFullYear(Number(year), month - 1, day)
  const isDay = Number(year) > 0 && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  if (!isDay || Number(hour) > 23 || Number(minute) > 59 || Number(second) > 59) return undefined
  const fields = date.getTime() / 1000 + Number(hour) * 3600 + Number(minute) * 60 + Number(second) + Number(`0.${fraction}`)
  if (!zone) return { fields }
  const [hours, minutes] = zone === "Z" ? [0, 0] : [Number(zone.slice(1, 3)), Number(zone.replace(":", "").slice(3) || 0)]
  return { fields, offset: (zone[0] === "-" ? -1 : 1) * (hours * 3600 + minutes * 60) }
}

const dayOf = (seconds: number) => Math.floor(seconds / 86400) * 86400

/** Python's `float()`: of a text, a number as Python writes one. */
function toFloat(value: unknown): number | undefined {
  if (typeof value === "number" || typeof value === "boolean") return Number(value)
  if (typeof value !== "string") return undefined
  const text = value.trim()
  if (/^[+-]?(\d+(_\d+)*(\.(\d+(_\d+)*)?)?|\.\d+(_\d+)*)(e[+-]?\d+(_\d+)*)?$/i.test(text)) return Number(text.replace(/_/g, ""))
  if (/^[+-]?(inf|infinity|nan)$/i.test(text)) return NaN
  return undefined
}

const isBlank = (value: unknown) => value === null || value === ""
/** Python's `not value`. */
const isFalsy = (value: unknown) => !value || (Array.isArray(value) && ((value[0] === "L" && value.length === 1) || (value[0] === "O" && Object.keys(value[1] as object).length === 0)))

function toText(value: unknown): unknown {
  if (value === null) return null
  if (typeof value !== "number") return pythonText(value)
  return Number.isInteger(value) && Math.abs(value) < 2 ** 53 ? String(value) : pythonFloat(Number(value.toPrecision(15)), 15)
}

function toDate(value: unknown): unknown {
  if (isBlank(value)) return null
  if (typeof value === "string") {
    const iso = readIso(value)
    return iso ? dayOf(iso.fields) : value
  }
  if (Array.isArray(value) && value[0] === "D") return dayOf(value[1] + offsetAt(value[1], value[2]))
  if (Array.isArray(value) && value[0] === "d") return value[1]
  return toFloat(value) ?? pythonText(value)
}

function toDateTime(value: unknown, zone: string): unknown {
  if (isBlank(value)) return null
  if (typeof value === "string") {
    const iso = readIso(value)
    if (!iso) return value
    return iso.offset === undefined ? timeAt(iso.fields, zone) : iso.fields - iso.offset
  }
  if (Array.isArray(value) && value[0] === "D") return value[1]
  if (Array.isArray(value) && value[0] === "d") return timeAt(value[1], zone)
  return toFloat(value) ?? pythonText(value)
}

/** The items of a list written as JSON, or undefined: Grist reads a text that starts with "[" so. */
function jsonList(value: unknown): unknown[] | undefined {
  if (typeof value !== "string" || !value.startsWith("[")) return undefined
  try {
    return (JSON.parse(value) as unknown[]).map(asItIs)
  } catch {
    return undefined
  }
}

function toChoices(value: unknown): unknown {
  if (isFalsy(value)) return null
  const items = jsonList(value) ?? (Array.isArray(value) && value[0] === "L" ? value.slice(1) : undefined)
  if (items) return ["L", ...items.map(pythonText)]
  if (Array.isArray(value) && value[0] === "O") return ["L", ...Object.keys(value[1] as object)]
  return pythonText(value)
}

/** The row a value points at, or undefined: only a whole number is one, never the text of a number. */
function toRow(value: unknown): number | undefined {
  if (isFalsy(value)) return 0
  if (value === true) return 1
  if (!isInt(value)) return undefined
  if (value < 0) throw new Error(`[Sandbox] ValueError Reference to temporary row id ${value} before it was added; add that row earlier in the bundle, or set this reference in a later action`)
  return value
}

function toRef(value: unknown): unknown {
  const one = Array.isArray(value) && value[0] === "L" ? (value[1] ?? 0) : value
  return toRow(one) ?? pythonText(one)
}

function toRefList(value: unknown): unknown {
  if (isFalsy(value)) return null
  const parsed = jsonList(value)
  if (parsed?.length === 0) return null
  const items = parsed?.every((item) => isInt(item) && item > 0) ? parsed : Array.isArray(value) && value[0] === "L" ? value.slice(1) : [value]
  const rows = items.map(toRow)
  return rows.includes(undefined) ? pythonText(value) : ["L", ...rows]
}

/** What each type of column stores: of nothing (a new row's cell), and of a value written to it. */
const STORES: Record<string, { empty: unknown; from: (value: unknown, of: string) => unknown }> = {
  Text: { empty: "", from: toText },
  Choice: { empty: "", from: toText },
  Numeric: {
    empty: 0,
    from(value) {
      if (isBlank(value)) return null
      const number = toFloat(value)
      if (number === undefined) return pythonText(value)
      return Number.isFinite(number) ? number : null
    },
  },
  Int: {
    empty: 0,
    from(value) {
      if (isBlank(value)) return null
      const whole = Math.trunc(toFloat(value) ?? NaN)
      return isInt(whole) ? whole : pythonText(value)
    },
  },
  Bool: {
    empty: false,
    from(value) {
      if (isFalsy(value)) return false
      if (typeof value === "number") return true
      if (typeof value === "string" && /^(true|yes|1|false|no|0)$/i.test(value)) return /^(true|yes|1)$/i.test(value)
      return value === true || pythonText(value)
    },
  },
  Date: { empty: null, from: toDate },
  DateTime: { empty: null, from: toDateTime },
  ChoiceList: { empty: null, from: toChoices },
  Ref: { empty: 0, from: toRef },
  RefList: { empty: null, from: toRefList },
  Attachments: { empty: null, from: toRefList },
  Any: { empty: null, from: (value) => value },
}

const storesOf = (base: string) => STORES[base] ?? STORES.Any!

/** The cell of a row nobody wrote to. */
export function emptyCell(type: string | undefined): unknown {
  return storesOf(splitType(type)[0]).empty
}

/**
 * What Grist stores of a value written to a column of that type: the value
 * converted, or its text when it can't be. The value goes to Grist as JSON,
 * so a `Date` arrives as its ISO text, and `NaN` as null.
 */
export function storeCell(value: unknown, type: string | undefined): unknown {
  const [base, of] = splitType(type)
  const received = understood(value === undefined ? null : JSON.parse(JSON.stringify(value)))
  return Array.isArray(received) && received[0] === "E" ? received : storesOf(base).from(received, of)
}

/** A cell of a test's own rows: as Grist stores it, but a date may be a `Date` or its ISO text, and a list an array. */
export function givenCell(value: unknown, type: string | undefined): unknown {
  if (value === undefined) return emptyCell(type)
  if (Array.isArray(value) && !isTagged(value)) return ["L", ...value.map((item) => givenCell(item, "Any"))]
  const [base, of] = splitType(type)
  const isDate = base === "Date" || base === "DateTime"
  if (!(value instanceof Date)) return isDate && typeof value === "string" ? storesOf(base).from(value, of) : value
  const seconds = value.getTime() / 1000
  if (isDate) return seconds
  const { timezone } = value as Date & { timezone?: string }
  return timezone === undefined ? ["d", seconds] : ["D", seconds, timezone]
}

// ---------- stored --> sent ----------

/**
 * The cell as Grist sends it to a widget: a date and a reference with the
 * tag their column's type gives them. `typed` (`cellFormat: "typed"`) tags a
 * list of references too, and sends an empty list as one.
 */
export function tagCell(stored: unknown, type: string | undefined, typed = false): unknown {
  const [base, of] = splitType(type)
  if (typeof stored === "number") {
    switch (base) {
      case "Date":
        return ["d", stored]
      case "DateTime":
        return ["D", stored, of || "UTC"]
      case "Ref":
        return ["R", of, stored]
    }
  } else if (typed && (stored === null || (Array.isArray(stored) && stored[0] === "L"))) {
    const items = stored === null ? [] : (stored as unknown[]).slice(1)
    switch (base) {
      case "ChoiceList":
        return ["L", ...items]
      case "RefList":
        return ["r", of, items]
      case "Attachments":
        return ["r", "_grist_Attachments", items]
    }
  }
  return stored
}

// ---------- sent --> read ----------

// Grist's plugin API gives a widget objects of these classes. It doesn't
// export them: a widget knows them by their name and fields.

class GristDate extends Date {
  override toString() {
    return this.toISOString().slice(0, 10)
  }
}

class GristDateTime extends Date {
  timezone: string
  constructor(ms: number, timezone: string) {
    super(ms)
    this.timezone = timezone
  }
  override toString() {
    return this.toISOString()
  }
}

class Reference {
  constructor(
    public tableId: string,
    public rowId: unknown
  ) {}
  toString() {
    return `${this.tableId}[${this.rowId}]`
  }
}

class ReferenceList {
  constructor(
    public tableId: string,
    public rowIds: unknown
  ) {}
  toString() {
    return `${this.tableId}[[${this.rowIds}]]`
  }
}

class RaisedException {
  user_input: unknown
  constructor(
    public name: string,
    public message?: string,
    public details?: string,
    input?: { u?: unknown }
  ) {
    this.user_input = input?.u
  }
  /** As Grist shows it, e.g. "#DIV/0!". */
  toString() {
    switch (this.name) {
      case "ZeroDivisionError":
        return "#DIV/0!"
      case "UnmarshallableError":
        return this.details || `#${this.name}`
      case "InvalidTypedValue":
        return `#Invalid ${this.message}: ${this.details}`
    }
    return `#${this.name}`
  }
}

class UnknownValue {
  constructor(public value: unknown) {}
  toString() {
    return String(this.value)
  }
}

class PendingValue {
  toString() {
    return "Loading..."
  }
}

class CensoredValue {
  toString() {
    return "CENSORED"
  }
}

/** The value the plugin API gives a widget of a cell Grist sends, with `keepEncoded` off. */
export function decodeCell(sent: unknown): unknown {
  if (!Array.isArray(sent)) return sent
  const [code, first, second, third, fourth] = sent
  switch (code) {
    case "L":
      return sent.slice(1).map(decodeCell)
    case "O":
      return mapValues(first as Record<string, unknown>, decodeCell)
    case "d":
      return new GristDate(first * 1000)
    case "D":
      return new GristDateTime(first * 1000, String(second))
    case "R":
      return new Reference(String(first), second)
    case "r":
      return new ReferenceList(String(first), second)
    case "E":
      return new RaisedException(first, second, third, fourth)
    case "C":
      return new CensoredValue()
    case "P":
      return new PendingValue()
    case "U":
      return new UnknownValue(first)
  }
  return new UnknownValue(`${code}(${JSON.stringify(sent.slice(1)).slice(1, -1)})`)
}
