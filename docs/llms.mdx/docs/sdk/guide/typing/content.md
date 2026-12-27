# Typed reads (/docs/sdk/guide/typing)

A widget declares the columns it needs, with their Grist types, in
`defineGristWidget({ columns })`. That one declaration gives it typed
records, checked at runtime, with no schema to fetch and no full access.

## Declare once [#declare-once]

```tsx
import { defineGristWidget, gristCellText } from "grist-widget-sdk"

export const widget = defineGristWidget({
  title: "Tasks",
  requiredAccess: "read table",
  columns: [
    { name: "Title", type: "Text" },
    { name: "Due", type: "Date", optional: true },
    { name: "Owner", type: "Ref:People" },
  ],
})

function Tasks() {
  const w = widget.useGrist()
  // w.mappedRecords: { id: number; Title: string | null; Owner: number | null; Due?: string | null; cells }[] | null
  const late = (w.mappedRecords ?? []).filter((t) => t.Due && t.Due < "2026-02-01")
  return (
    <ul>
      {late.map((t) => (
        <li key={t.id}>
          {t.Title}, {gristCellText(t.cells.Owner)}
        </li>
      ))}
    </ul>
  )
}
```

`defineGristWidget()` keeps the column names and types literal, so
`widget.useGrist()` is typed from the declaration: no generics, no
annotation. `GristWidgetRow<typeof widget>` names the record type for a
component's props. `src/app/App.tsx` exports `widget`, and `mountGristWidget()`
reads it (with the title, for the page).

## What a cell becomes [#what-a-cell-becomes]

Each mapped cell is the plain value its declared type promises:

| Declared type | Value | Empty cell |
| --- | --- | --- |
| `Text` | `string` | `""` |
| `Numeric`, `Int` | `number` | `null` |
| `Bool` | `boolean` | `false` |
| `Date` | the day, `"2026-01-05"` | `null` |
| `DateTime` | `Date` | `null` |
| `Choice` | `string` | `null` |
| `ChoiceList` | `string[]` | `[]` |
| `Ref` | the row's id, `number` | `null` |
| `RefList`, `Attachments` | row ids, `number[]` | `[]` |
| `Any`, or no type | the value of what it holds | `null` |

A day is text: it compares and sorts as it is, and no time zone can move it. A
`DateTime` is an instant: show it on the person's clock, or its column's.

A column that accepts several types (`"Text,Ref"`) gives the value of the
column the person mapped. An `allowMultiple` column is a list, one value per
mapped column. Grist offers a column for mapping by its base type: a declared
`Ref:People` accepts any reference column, `DateTime:Europe/Paris` any date
and time column. Neither Grist nor the SDK checks what follows the colon: the
cell says it, in `table` and `timezone`.

## The cell behind the value [#the-cell-behind-the-value]

`null` says that there is no value, not why. `t.cells.Due` is the cell, told
apart by its `kind`: a value of its type, or `empty`, `hidden` (the access
rules hide it), `error` (its formula failed), `misfit` ("soon" in a Date
column) or `pending`. Each one is described in
[`readGristCell`](/docs/sdk/api/helpers#readgristcellraw-type).

- **To show a cell,** write `gristCellText(cell, column)`: an error or a
  hidden cell then says what it is, as in Grist. `{t.Amount ?? 0}` would show
  an amount nobody can see as zero.
- **A reference** is its row's id, and its cell also has what the column
  shows: `gristCellText(t.cells.Owner)` is the person's name.

`w.record`, `w.records` and `w.fetchRows()` give cells too, under the table's
own column ids: `row.cells.Due_date`. `gristCellValue(cell, type)` is a cell's
plain value.

## Cells that don't fit [#cells-that-dont-fit]

An error, or a cell that holds something else than its declared type, is
listed in `w.cellIssues`, for the document's owner to fix:

```ts
type GristCellIssue = { rowId: number; column: string; message: string; value: unknown }
// { rowId: 4, column: "Amount", message: '"n/a" doesn\'t fit a Numeric column', value: { kind: "misfit", text: "n/a" } }
```

`mountGristWidget()` shows an alert above the widget naming the first one
(`cell-issues`). A hidden cell isn't one: count it with
`t.cells.Amount.kind === "hidden"`. (A column whose type changes to one the
declaration doesn't accept is unmapped instead.)

## More rules: a Standard Schema [#more-rules-a-standard-schema]

For rules beyond the type (a range, an email format), pass any
[Standard Schema](https://standardschema.dev) validator as `schema` in the
declaration: zod 4, valibot and arktype all implement it. It runs on each
mapped record, `cells` included; its issues join `cellIssues`, and its
output (coercions, defaults) becomes the record. The SDK depends on none of
these libraries: a widget ships one only if it uses it.

```ts no-check
import { z } from "zod"
import { defineGristWidget } from "grist-widget-sdk"

export const widget = defineGristWidget({
  requiredAccess: "read table",
  columns: [{ name: "Email", type: "Text" }, { name: "Age", type: "Int" }],
  schema: z.object({ Email: z.string().email(), Age: z.number().min(0).nullable() }).passthrough(),
})
```

Only synchronous validators: an asynchronous one is reported as an issue.

## Any table [#any-table]

`w.fetchRows(tableId)` gives any table's rows as cells, each read by its
column's own type (full access), with no declaration:

```tsx no-check
const people = await w.fetchRows("People")
const names = people.map((person) => gristCellText(person.cells.Name))
```