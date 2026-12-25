// The hard document the recorder (../record.mjs) makes in a real Grist: every
// column type, and for each the cells that went wrong in a widget or could.
// Add a case here, record again, and the comparison (packages/core/tests/
// recording/) judges the emulator and the SDK on it.

const day = 1794441600 // 2026-11-12
const at = 1794533400 // 2026-11-13 at 01:30 UTC, still the 12th in New York
const longAgo = -55772755200 // 0202-08-20, a year mistyped
const farAway = 253402300800 // 10000-01-01
const choices = { choices: ["Red", "Blue", "L", "E", "C"] }
const error = ["E", "ValueError", "not a value"]

/** People: Grace's row is hidden from the widget's user, and so is Hedy's name. */
export const PEOPLE = {
  columns: { Name: "Text", Rank: "Numeric", Born: "Date", Secret: "Text" },
  rows: {
    Name: ["Ada", "Linus", "", "Grace", "Hedy"],
    Rank: [1001, 2, 3, 4, 5],
    Born: [-4862246400, -345600, null, 0, 0],
    Secret: ["s1", "s2", "s3", "s4", "s5"],
  },
}
const ADA = 1
const LINUS = 2
const NAMELESS = 3
const HIDDEN_ROW = 4
const HIDDEN_NAME = 5
const NOBODY = 99

const refCases = {
  ordinary: ADA,
  "row 0": 0,
  null: null,
  "a row that doesn't exist": NOBODY,
  "a row with an empty name": NAMELESS,
  "a row the rules hide": HIDDEN_ROW,
  "a row whose name the rules hide": HIDDEN_NAME,
  "text in place of a reference": "Nobody",
  "an error": error,
}

/**
 * The columns read, each with its cells as they are written, or a formula's
 * Python. `shows`: the column of People a reference shows. Every column also
 * has a cell the rules hide, which holds its first one.
 */
export const COLUMNS = {
  Text: {
    type: "Text",
    cells: { ordinary: "hello", empty: "", null: null, digits: "007", "markup, lines, emoji": "<b>x</b> & y\nline 2 😀", "an error": error },
  },
  Numeric: {
    type: "Numeric",
    cells: { ordinary: 1234.5, zero: 0, null: null, "very large": 1e21, "very small": -1e-7, "text in place of a number": "n/a", "an error": error },
  },
  Int: {
    type: "Int",
    cells: { ordinary: 42, zero: 0, null: null, "the largest": 2147483647, "text in place of a number": "n/a", "an error": error },
  },
  Bool: {
    type: "Bool",
    cells: { true: true, false: false, null: null, "text in place of a boolean": "maybe", "an error": error },
  },
  Date: {
    type: "Date",
    cells: { ordinary: day, null: null, "1970-01-01": 0, "the year 202": longAgo, "the year 10000": farAway, "text in place of a date": "soon", "an error": error },
  },
  DateTime: {
    type: "DateTime:America/New_York",
    cells: {
      ordinary: at,
      null: null,
      "1970-01-01": 0,
      "the year 202": longAgo,
      "half a second": at + 0.5,
      "text in place of a date": "later",
      "an error": error,
    },
  },
  Choice: {
    type: "Choice",
    widgetOptions: choices,
    cells: { ordinary: "Red", empty: "", null: null, "not one of the choices": "Green", "an error": error },
  },
  ChoiceList: {
    type: "ChoiceList",
    widgetOptions: choices,
    cells: {
      ordinary: ["L", "Red", "Blue"],
      null: null,
      "no choice": ["L"],
      "a first choice L": ["L", "L", "Red"],
      "a first choice E": ["L", "E", "Red"],
      "the choice C alone": ["L", "C"],
      "text in place of a list": "Red",
      "an error": error,
    },
  },
  Ref: { type: "Ref:People", shows: "Name", cells: refCases },
  RefNumber: { type: "Ref:People", shows: "Rank", cells: { ordinary: ADA, "row 0": 0, "a row that doesn't exist": NOBODY } },
  RefDate: { type: "Ref:People", shows: "Born", cells: { ordinary: LINUS, "row 0": 0 } },
  RefHidden: { type: "Ref:People", shows: "Secret", cells: { ordinary: ADA, "row 0": 0 } },
  RefRowId: { type: "Ref:People", cells: { ordinary: ADA, "row 0": 0, "text in place of a reference": "Nobody" } },
  RefList: {
    type: "RefList:People",
    shows: "Name",
    cells: {
      ordinary: ["L", ADA, LINUS],
      null: null,
      "no row": ["L"],
      "a row that doesn't exist": ["L", ADA, NOBODY],
      "a row and a name the rules hide": ["L", ADA, HIDDEN_ROW, HIDDEN_NAME],
      "text in place of a list": "Nobody",
      "an error": error,
    },
  },
  RefListDate: { type: "RefList:People", shows: "Born", cells: { ordinary: ["L", ADA, NAMELESS] } },
  RefListRowId: { type: "RefList:People", cells: { ordinary: ["L", ADA, LINUS], null: null } },
  Attachments: {
    type: "Attachments",
    cells: { ordinary: ["L", 1, 2], null: null, "a file that doesn't exist": ["L", 98], "text in place of a list": "file.pdf", "an error": error },
  },
  Any: {
    type: "Any",
    cells: {
      text: "hello",
      number: 4.5,
      true: true,
      null: null,
      "a date": ["d", day],
      "a date and time": ["D", at, "Europe/Paris"],
      "a list": ["L", 1, "a"],
      "a list whose first item is E": ["L", "E", "a"],
      "a list of dates": ["L", ["d", day], ["D", at, "Europe/Paris"]],
      "a dict": ["O", { b: 1, a: ["d", day] }],
      "a record": ["R", "People", LINUS],
      "several records": ["r", "People", [ADA, LINUS]],
      "an error": error,
    },
  },
  Formula: {
    type: "Any",
    formula: {
      text: "'hello'",
      None: "None",
      "a whole number": "42",
      "a whole number too large for Grist": "10 ** 12",
      "not a number": "float('nan')",
      infinity: "float('inf')",
      "a date": "datetime.date(2026, 11, 12)",
      "a date and time": "$Moment",
      "a date and time with no zone": "datetime.datetime(2026, 11, 12, 9, 30)",
      "a list of dates": "[datetime.date(2026, 11, 12), $Moment, None]",
      "an empty list": "[]",
      "a tuple": "(1, 'a')",
      "a dict": "{'b': [1], 'a': People.lookupOne(Name='Linus')}",
      "a dict with keys that aren't text": "{1: 2}",
      "a set": "{1, 2}",
      "a duration": "datetime.timedelta(hours=2)",
      "a record": "People.lookupOne(Name='Linus')",
      "no record": "People.lookupOne(Name='Nobody')",
      "several records": "People.lookupRecords(Rank=1001)",
      "a division by zero": "1 / 0",
      "an exception": "raise ValueError('not a value')",
      "a type error": "1 + 'a'",
      "a use of text in place of a date": "$TextInDate.year",
    },
  },
  FormulaDate: { type: "Date", formula: { ordinary: "datetime.date(2026, 11, 12)", None: "None", text: "'soon'", "a division by zero": "1 / 0" } },
  FormulaRef: {
    type: "Ref:People",
    shows: "Name",
    formula: { ordinary: "People.lookupOne(Name='Linus')", "no record": "People.lookupOne(Name='Nobody')", "a division by zero": "1 / 0" },
  },
}

/** Columns the formulas and the rules read, the same on every row but `Hidden`; nothing records them. */
export const HELPERS = {
  Hidden: { type: "Bool", value: false },
  Moment: { type: "DateTime:America/New_York", value: at },
  TextInDate: { type: "Date", value: "soon" },
}

/** The columns written to: one of each type. */
export const WRITTEN = ["Text", "Numeric", "Int", "Bool", "Date", "DateTime", "Choice", "ChoiceList", "Ref", "RefList", "Attachments", "Any"]

/** The values written to each of them, as notation.mjs writes them. */
export const VALUES = [
  null,
  { $undefined: true },
  "",
  "hello",
  "Red",
  "Ada",
  "12",
  "4.5",
  "1,234.5",
  "true",
  "2026-11-12",
  "2026-11-12T09:30:00Z",
  "11/12/2026",
  "Red, Blue",
  '["Red","Blue"]',
  "[1,2]",
  0,
  1,
  4.5,
  -1,
  NOBODY,
  1e21,
  day,
  // Milliseconds, as Date.now() gives: past 32 bits, Grist takes a whole number for a decimal one.
  day * 1000,
  { $number: "NaN" },
  { $number: "Infinity" },
  true,
  false,
  // A Date, and one that carries a zone, as a widget reads a date and time.
  { $Date: "2026-11-12T00:00:00.000Z" },
  { $Date: "2026-11-13T01:30:00.000Z", timezone: "America/New_York" },
  ["d", day],
  ["D", at, "Europe/Paris"],
  // Lists as Grist stores them, and bare.
  ["L"],
  ["L", "Red", "Blue"],
  ["L", "L", "Red"],
  ["L", ADA, LINUS],
  ["L", ADA, ADA],
  ["L", NOBODY],
  [],
  ["Red", "Blue"],
  [ADA, LINUS],
  // References, as a widget reads them and as Grist sends them.
  { $Reference: { tableId: "People", rowId: LINUS } },
  { $ReferenceList: { tableId: "People", rowIds: [ADA, LINUS] } },
  ["R", "People", LINUS],
  ["r", "People", [ADA, LINUS]],
  { a: 1 },
  ["O", { a: 1 }],
  // Lists, dates and dicts as a widget reads them in an Any column.
  { $Date: "2026-11-13T01:30:00.000Z", timezone: "Europe/Paris" },
  [1, "a"],
  ["E", "a"],
  [{ $Date: "2026-11-12T00:00:00.000Z" }, { $Date: "2026-11-13T01:30:00.000Z", timezone: "Europe/Paris" }],
  { a: { $Date: "2026-11-12T00:00:00.000Z" }, b: 1 },
  // What a widget reads and shouldn't write back.
  { $CensoredValue: {} },
  ["C"],
  error,
  ["U", "x"],
]

/** Text a person would type, written with `parseStrings` in a French document that counts in euros. */
export const FRENCH = {
  settings: { locale: "fr-FR", currency: "EUR" },
  writes: {
    Numeric: ["1234,5", "1 234,5", "1,234.5", "4.5", "12 €", "€12", "$12", "12%"],
    Int: ["1 234", "4,5"],
    Bool: ["vrai", "true"],
    Date: ["2026-11-12", "12/11/2026", "11/12/2026", "31/12/2026"],
    DateTime: ["12/11/2026 09:30", "2026-11-12T09:30:00Z"],
  },
}

/** The declared columns of a second section, and the document's column each is mapped to. */
export const MAPPED = [
  { name: "text", type: "Text", to: "Text" },
  { name: "textOnChoice", type: "Text", to: "Choice" },
  { name: "textOnAny", type: "Text", to: "Any" },
  { name: "numericOnInt", type: "Numeric", to: "Int" },
  { name: "dateOnDateTime", type: "Date", to: "DateTime" },
  { name: "dateTime", type: "DateTime", to: "DateTime" },
  { name: "dateTimeWithZone", type: "DateTime:America/New_York", to: "DateTime" },
  { name: "ref", type: "Ref", to: "Ref" },
  { name: "refWithTable", type: "Ref:People", to: "Ref" },
  { name: "textOrRef", type: "Text,Ref", to: "Ref" },
  { name: "refList", type: "RefList", to: "RefList" },
  { name: "attachments", type: "Attachments", to: "Attachments" },
  { name: "any", type: "Any", to: "Date" },
  { name: "strictAny", type: "Any", strictType: true, to: "Date" },
  { name: "noType", to: "Date" },
  { name: "optional", type: "Text", optional: true, to: null },
  { name: "several", type: "Numeric,Int", allowMultiple: true, to: ["Numeric", "Text", "Int"] },
]
