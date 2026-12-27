# Helpers (/docs/sdk/api/helpers)

Pure functions, exported from `grist-widget-sdk` (the user actions from
`grist-widget-sdk/actions`). None needs React or Grist.

## Cells [#cells]

### `readGristCell(raw, type?)` [#readgristcellraw-type]

What a cell holds, whichever way Grist sent it: as it is stored (the REST API),
or encoded with its kind (`cellFormat: "typed"`). `type`
is its column's, as `listColumns()` gives it. It returns a `GristCell`, told
apart by its `kind`:

| `kind` | What it has |
| --- | --- |
| `text`, `number`, `bool` | `value` |
| `date` | `value`: the day, `"2026-01-05"` |
| `datetime` | `value`: a `Date`; `timezone`: its column's |
| `list`, `dict` | `value`: an array, or an object, of cells |
| `ref`, `refs` | `value`: the row's id, or an array of them; `table`, `""` where Grist before 1.7.12 doesn't say it; `shown`: what the column shows for them, when it was read (for `refs` an array, of one item when the whole list is an error or hidden) |
| `empty` | nothing: an empty text or list, no row |
| `hidden` | nothing: the access rules hide the cell |
| `misfit` | `text`: what the column doesn't take, `"soon"` in a Date column |
| `error` | `name` and `message`: its formula failed |
| `pending` | nothing: Grist hasn't computed it yet |

Only a value has a `value`, so a hidden cell or an error is never taken for
data:

```tsx
import { readGristCell } from "grist-widget-sdk"

const due = readGristCell(1767571200, "Date") // { kind: "date", value: "2026-01-05" }
const late = due.kind === "date" && due.value < "2026-02-01" // true

readGristCell("soon", "Date")                 // { kind: "misfit", text: "soon" }
readGristCell(["L", "Red"], "ChoiceList")     // { kind: "list", value: [{ kind: "text", value: "Red" }] }
readGristCell(["C"], "ChoiceList")            // { kind: "hidden" }
console.log(late)
```

The rows of `useGrist()` are read already: use it for what comes another way,
the REST API or a user action. A cell as it is
stored needs its column's own type, from `listColumns()`: a type as a widget
declares it, `"Date,DateTime"` or `"DateTime"`, doesn't say whether
`1767571200` is a day or an instant, nor in which time zone.

### `gristCellText(cell, column?, settings?)` [#gristcelltextcell-column-settings]

A cell as Grist's own grid writes it, for a card's line, a list, a search, a
letter. `column` says how its column writes numbers and dates, as
`listColumns()` gives it: `{ type, widgetOptions }`, and in `shows` the same of
the column a reference shows. Without it, a number is `1234.5` (`1234,5` in a
French document), a date `2026-01-05`, a date and time `2026-01-05 2:30pm` on
its column's clock. A hidden cell is `CENSORED`, an error `#ValueError`, an
empty cell `""`.

A reference that shows no column is `People[2]`, which takes `column` too:
without it, a row of the widget's section may read `2`. Attachments, which the
grid draws, are `2 files`, in the widget's language.

```tsx
import { gristCellText, readGristCell } from "grist-widget-sdk"

const column = { type: "Date", widgetOptions: { dateFormat: "DD/MM/YYYY" } }
gristCellText(readGristCell(1767571200, column.type), column) // "05/01/2026"
```

The document's locale and currency come from Grist, as for
[typed text](#text-typed-for-a-cell); `settings` replaces them.

A custom date format is written as Grist writes it, but for these tokens,
which are left as they are typed: a locale's formats and weeks (`L`, `LT`,
`w`, `gg`; the ISO weeks `W` and `GG` are written), ordinals other than `Do`,
fractions of a second other than `SSS`, `k`, `X`, `x`, `zz`, eras (`N`, `y`),
`YYYYY`, and a `\` escape. Some time zones have another short name than in
Grist: `GMT+9` for `JST`.

### `gristCellValue(cell, type?)` [#gristcellvaluecell-type]

A cell's plain value, as `w.mappedRecord` gives it: a text, a number, a day, a
`Date`, a list, a row's id. With its column's `type`, an empty cell is the
column's empty value (`""`, `false`, `[]`). A cell that holds no value is `null`.

```tsx
import { gristCellValue, readGristCell } from "grist-widget-sdk"

gristCellValue(readGristCell(["L", "Red"], "ChoiceList")) // ["Red"]
gristCellValue(readGristCell(null, "ChoiceList"), "ChoiceList") // []
```

### `normalizeGristChoiceListEntries(widgetOptions)` [#normalizegristchoicelistentrieswidgetoptions]

A Choice or ChoiceList column's `widgetOptions` as a flat list for a
dropdown: `[{ value, label, fillColor?, textColor? }]`.

### `resolveGristFormulaKind(column)` [#resolvegristformulakindcolumn]

A replica column's formula kind: `"computed"` (a formula column),
`"trigger"` (a data column with a trigger formula), `"empty_slot"` or
`"none"`.

```tsx
import { resolveGristFormulaKind } from "grist-widget-sdk"

resolveGristFormulaKind({ type: "Numeric", isFormula: true, formula: "$Price * $Qty" }) // "computed"
resolveGristFormulaKind({ type: "Text", isFormula: false })                              // "none"
```

## A failed call [#a-failed-call]

### `gristErrorText(error)` [#gristerrortexterror]

Why a call to Grist failed, for a person to read, in the widget's language:

- "This document is open read-only.";
- "Someone changed it meanwhile (Status).", for a write given `seen`;
- "The row isn't in the table any more.";
- "The document's access rules hide it from you (Status).", or "don't allow
  it".

Anything else is in Grist's words, which are in English. `error.message` is
always in English, with more detail: what the cell holds now, the row's number,
the kind of rule that refused.

```tsx
import { gristErrorText, useGrist } from "grist-widget-sdk"

export function useSave(show: (problem: string) => void) {
  const w = useGrist()
  return (id: number) => w.table.update({ id, fields: { Done: true } }, { alert: false }).catch((err) => show(gristErrorText(err)))
}
```

## Links [#links]

### `httpUrl(value)` [#httpurlvalue]

A link or a source from a document's data, as an absolute `http:` or
`https:` URL, or `undefined`. Pass every URL that comes from a cell through
it before it reaches an `href` or a `src`: it refuses `javascript:`, `data:`
and other schemes, relative URLs, and credentials
(`https://bank.example@evil.example`). It doesn't judge the host: an http(s)
`src` from a cell can still load from any server the browser reaches.

```tsx no-check
<a href={httpUrl(row.Website)}>{row.Name}</a>
```

```tsx
import { httpUrl } from "grist-widget-sdk"

httpUrl(" https://example.com/a b ") // "https://example.com/a%20b"
httpUrl("javascript:alert(1)")       // undefined
```

## User actions [#user-actions]

Builders for `useGrist().applyActions([...])`, which applies them together,
as one step of Grist's undo. They are exported from `grist-widget-sdk/actions`:

```ts
import { gristAddColumnAction } from "grist-widget-sdk/actions"
```

| Builder | Action |
| --- | --- |
| `gristAddRecordAction(tableId, values)` | `["AddRecord", tableId, null, values]` |
| `gristUpdateRecordAction(tableId, rowId, patch)` | `["UpdateRecord", tableId, rowId, patch]` |
| `gristRemoveRecordAction(tableId, rowId)` | `["RemoveRecord", tableId, rowId]` |
| `gristBulkAddRecordAction(tableId, values, rowIds?)` | `["BulkAddRecord", tableId, ids, { col: [...] }]`: Grist allocates the ids unless given |
| `gristBulkUpdateRecordAction(tableId, rowIds, values)` | `["BulkUpdateRecord", tableId, rowIds, { col: [...] }]` |
| `gristBulkRemoveRecordAction(tableId, rowIds)` | `["BulkRemoveRecord", tableId, rowIds]` |
| `gristAddTableAction(tableId, columns)` | `["AddTable", tableId, columns]`, each column `{ id, type?, … }` |
| `gristAddColumnAction(tableId, colId, colInfo)` | `["AddColumn", tableId, colId, colInfo]` |
| `gristAddVisibleColumnAction(tableId, colId, colInfo)` | `["AddVisibleColumn", ...]`: also shows it in the section |
| `gristModifyColumnAction(tableId, colId, colInfo)` | `["ModifyColumn", ...]` |
| `gristRenameColumnAction(tableId, colId, newColId)` | `["RenameColumn", ...]` |
| `gristRemoveColumnAction(tableId, colId)` | `["RemoveColumn", ...]` |

```tsx
import type { UseGristResult } from "grist-widget-sdk"
import {
  gristAddRecordAction,
  gristAddTableAction,
  gristAddVisibleColumnAction,
  gristBulkAddRecordAction,
  gristModifyColumnAction,
  gristRemoveColumnAction,
  gristRemoveRecordAction,
  gristUpdateRecordAction,
} from "grist-widget-sdk/actions"

// One step of Grist's undo: the schema and the rows change together.
async function reorganise(w: UseGristResult) {
  await w.applyActions([
    gristAddTableAction("Archive", [{ id: "Title", type: "Text" }]),
    gristAddVisibleColumnAction("Tasks", "Owner", { type: "Text" }),
    gristModifyColumnAction("Tasks", "Due", { type: "Date" }),
    gristRemoveColumnAction("Tasks", "Legacy"),
    gristAddRecordAction("Tasks", { Title: "Write the brief" }),
    gristBulkAddRecordAction("Tasks", { Title: ["Review", "Ship"] }),
    gristUpdateRecordAction("Tasks", 1, { Done: true }),
    gristRemoveRecordAction("Tasks", 2),
  ])
}
```

For other actions, write the tuple: `applyActions` takes any
`GristUserActionTuple`.

## Text typed for a cell [#text-typed-for-a-cell]

### `parseGristInput(column, text, settings?)` [#parsegristinputcolumn-text-settings]

What a person typed in a box, read as Grist's own cell would read it:
`{ ok: true, value }`, the value to write, or `{ ok: false, issue }`. `column`
is one `listColumns()` gives; only its type, and the currency and date format
of its settings, are read.

```tsx
import { parseGristInput } from "grist-widget-sdk"

const amount = { type: "Numeric" }
parseGristInput(amount, "1,234") // { ok: true, value: 1234 } in an English document, 1.234 in a French one
parseGristInput(amount, "26%") // { ok: true, value: 0.26 }
parseGristInput({ type: "Int" }, "1.5") // { ok: false, issue: "notInteger" }
parseGristInput({ type: "Date" }, "March 16, 2026") // { ok: true, value: "2026-03-16" }
parseGristInput({ type: "DateTime:Europe/Paris" }, "2026-03-16 14:30") // a Date, 13:30 UTC
```

- **A number** has the document's separators, digits, percent sign and
  parentheses, and the currency of the column or the document. Grist gives a
  widget US dollars both for a document set to them and for one that names no
  currency: the locale's currency is read then. To read dollars in another
  country's locale, set them on the column.
- **A date** is read as the browser's date box gives it (`2026-03-16`), then in
  the column's format, then with its month in English words. `3/4/2026` in a
  column with no format of its own isn't guessed: `notDate`. Its value is the
  day, `"2026-03-16"`. A date and time is read on its column's time zone's clock
  (UTC when it names none), and is a `Date`. A time followed by its zone's
  abbreviation (`14:30 CET`) and a column format with a weekday are `notDate`.
- **Nothing typed** is `null`, an empty cell (`false` in a Bool column). A
  Text, Choice or Any column takes the text as it is. A reference, a list or
  an attachment isn't typed: `unsupported`.

`issue` is `notNumber`, `notInteger`, `notDate`, `notBool` or `unsupported`, or
says that Grist would store the value but not as one its formulas can use:
`integerOutOfRange` past 32 bits, `dateOutOfRange` before the year 1 or after 9999.

Grist writes the document's locale and currency in the widget's address, so
they are known at once, at any access level. A widget [saved in the
document](/docs/sdk/guide/saved-in-the-document) has no address:
`listColumns()` reads them there, with the columns. Give `settings`
(`{ locale: "fr-FR", currency: "EUR" }`) to read text for another document.
Where they aren't known (outside Grist, or `settings` is `null`), only a
number as code writes it is read, `1234.5`: a separator is refused, never
guessed.

### `gristInputText(column, value, settings?)` [#gristinputtextcolumn-value-settings]

The reverse: a cell's value as the text to put in the box, which
`parseGristInput` reads back as the same value. A number is written with the
document's decimal sign and nothing else (`1234,5` in French), as Grist's own
cell opens it. A date is written as the browser's date boxes take it:
`2026-03-16`, or `2026-03-16T14:30` on its column's clock. The hour a clock
repeats when it goes back is read as its first: write only the boxes a person
changed.

`value` is a cell's `value`, or one `parseGristInput` read. A list isn't for a
box. To show any cell rather than edit it, use `gristCellText`.

```tsx
import { gristInputText } from "grist-widget-sdk"

gristInputText({ type: "Numeric" }, 1234.5) // "1234.5", or "1234,5" in a French document
```

## The document's language, currency and clock [#the-documents-language-currency-and-clock]

### `gristDocumentSettings()` [#gristdocumentsettings]

For a widget that writes its own numbers and days: `{ locale, currency,
timezone }`, such as `"th-TH"`, `"THB"` and `"Asia/Bangkok"`. The browser's
language and clock may be others: today there isn't always the day Grist's
`TODAY()` gives.

```tsx
import { gristDocumentSettings } from "grist-widget-sdk"

const { locale, timezone } = gristDocumentSettings() ?? {}
const today = new Intl.DateTimeFormat(locale, { timeZone: timezone, dateStyle: "long" }).format(new Date())
```

When the document names no currency, or US dollars, `currency` is the
locale's own: Grist tells a widget the same for both. The function gives
`null` outside Grist, and in a widget [saved in the document](/docs/sdk/guide/saved-in-the-document) until
its first `listColumns()`, which takes full access.