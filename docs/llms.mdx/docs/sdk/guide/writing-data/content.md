# Write data (/docs/sdk/guide/writing-data)

A widget writes four ways, from the simplest:
- **under your declared names:** `updateRecord` and `addRecord`;
- **any table, under its own column ids:** `w.getTable(tableId)`;
- **several changes as one:** `w.write()`;
- **anything else Grist does,** the schema included: `applyActions`.

All four need `requiredAccess: "full"`.

## Under your declared names [#under-your-declared-names]

```tsx
import { defineGristWidget } from "grist-widget-sdk"

export const widget = defineGristWidget({
  requiredAccess: "full",
  columns: [
    { name: "Title", type: "Text" },
    { name: "Tags", type: "ChoiceList" },
  ],
})

export function Actions() {
  const w = widget.useGrist()
  return (
    <>
      <button onClick={() => w.updateRecord({ Tags: ["urgent"] })}>Tag urgent</button>
      <button onClick={() => w.updateRecord(7, { Title: "Renamed" })}>Rename row 7</button>
      <button onClick={() => w.addRecord({ Title: "New task" })}>Add</button>
    </>
  )
}
```

- **`w.updateRecord(patch)`** writes the selected row; **`w.updateRecord(rowId,
  patch)`** any row of the table.
- **`w.addRecord(patch)`** adds a row and resolves to its id.
- Each name is written into the column the person mapped to it, and stored as
  Grist stores it there. What `w.mappedRecord` gives can be written back as it
  is: a list to a ChoiceList, a day (`"2026-01-05"`) to a Date column, a row's
  id to a Ref one. A value the column doesn't take is refused, and nothing is
  written.
- A name mapped to several columns (`allowMultiple`) takes a value for each, as
  it gave them. Another list leaves them as they are, and the "Write skipped"
  alert names it.

## Any table, under its own column ids [#any-table-under-its-own-column-ids]

```ts no-check
const tasks = w.getTable("Tasks")
await tasks.create([{ fields: { Title: "Buy milk" } }, { fields: { Title: "Walk the dog" } }])
await tasks.update({ id: 42, fields: { Done: true, Tags: ["home", "today"], Due: "2026-03-16" } })
await tasks.upsert({ require: { Email: "alice@example.com" }, fields: { Name: "Alice" } })
await tasks.destroy([1, 2, 3])
```

`w.table` is the same for the section's table. Each method takes one
record or a list. `create` resolves to the new id (or ids); `upsert`
updates the first row matching `require` (every one with
`onMany: "all"`, none of several with `"none"`), or adds one. Its other
options, `add: false` and `update: false`, leave out either. In Grist
1.7.10, an `upsert` is written, then rejects; not in 1.7.23.

The values are the ones a widget reads, never Grist's own form: `["L", "home"]`
would be two choices, and `null` empties a reference, not `0`. A cell can be given as it was read, `row.cells.Tags`.
`w.mapBack(patch)` gives `fields` from a patch under your declared names, for
several rows at once.

## Several changes as one [#several-changes-as-one]

```ts no-check
const [invoice] = await w.write(({ add, update, remove }) => {
  const invoice = add("Invoices", { Client: 12, Date: "2026-03-16" })
  for (const line of lines) add("Lines", { Invoice: invoice, Label: line.label, Amount: line.amount })
  update("Quotes", quote.id, { Status: "Invoiced" }, { seen: quote })
  remove("Drafts", 7)
})
```

- All of them are written, or none, and one Undo in Grist takes them back.
- `add` gives the new row, for a reference to it in the same write: the value of
  a Ref column to its table. It has no id yet, so a RefList can't take it: write
  the row first, then list its id in a second write, which is a second Undo.
  `w.write()` resolves to the ids of the rows added, in their order.
- The function makes the changes at once: read what it needs before, and don't
  make it `async`.
- The values, and `seen`, are as above and below.

## Without writing over someone else's change [#without-writing-over-someone-elses-change]

By default, the last to write wins. Pass the row as the person had it on
screen, and a cell that changed since is not written over:

```ts no-check
try {
  await w.updateRecord(row.id, { Title: title }, { seen: row, alert: false })
} catch (err) {
  if (!(err instanceof GristWriteError) || err.reason !== "conflict") throw err
  setTheirs(err.cells[0].now) // what the cell holds now, to show beside the person's own
}
```

- `row` is the record, kept from when the person began to edit. Only the
  columns written are compared. `w.table.update` and `w.getTable(id).update`
  take `seen` too: a row, or a list matched by id. So does `update` in `w.write()`.
- **A row written whole,** `{ ...row, Title: title }`, writes the title alone:
  what is left as it was seen stays as it is. Without `seen`, what someone
  changed since goes back to what `row` says, as an undo would have it. In a new
  row, or another, everything is written, and a text its column doesn't take
  ("soon" in a Date column), `null` in `row`, goes as that text. A hidden
  cell or an error is `null` too: it stays as it is, or the write is refused
  where it would be lost. So `null` over such a cell changes nothing. To copy
  a row without it, empty its column by its id:
  `w.table.create({ fields: { ...w.mapBack(row), [w.resolveMappedColumnId("Due")]: null } })`.
- **Take theirs:** write nothing. **Keep mine:** the same call, with what the
  person has now seen: `seen: { id: row.id, cells: { ...row.cells, Title: now } }`.
- The SDK compares just before it writes; Grist doesn't. A change that lands
  in between, about a tenth of a second, is still written over.
- Await a write before another that depends on it: two at once can land in
  either order.

## The schema, and several actions as one [#the-schema-and-several-actions-as-one]

`w.applyActions(actions, { desc })` applies Grist user actions as one step
of the document's undo. They go to Grist as they are: no value is checked
or encoded and nothing is compared, so a list would be stored as an error
cell. Write records with the methods above. Only an
update of a column that the access rules hide whole needs them. The builders in
`grist-widget-sdk/actions` write them for you:

```ts no-check
import { gristAddColumnAction, gristAddTableAction } from "grist-widget-sdk/actions"

await w.applyActions(
  [
    gristAddTableAction("Reports", { columns: [{ id: "Title", type: "Text" }] }),
    gristAddColumnAction("Reports", "CreatedAt", { type: "DateTime" }),
  ],
  { desc: "Set up the Reports table" },
)
```

There is a builder for each record and column action (`gristAddRecordAction`,
`gristBulkUpdateRecordAction`, `gristRenameColumnAction`, …: see the
[reference](/docs/sdk/api/helpers)); any other action is passed as Grist's
own tuple, `["RenameTable", "Old", "New"]`.

## While it writes, and when it fails [#while-it-writes-and-when-it-fails]

`w.actionStatus` is `"running"` while any write is in flight (overlapping
writes count as one run), then `"idle"`, or `"error"` with Grist's message
in `w.actionError`:

```tsx no-check
<button disabled={w.actionStatus === "running"} onClick={() => w.updateRecord({ Done: true })}>
  Done
</button>
```

A failed write also shows as an alert above the widget, with Grist's
message, or as an access alert when the widget wasn't granted full access
([Errors and alerts](/docs/sdk/guide/error-handling)). A write's promise
rejects with a `GristWriteError` for whoever awaits it; one nobody awaits (`onClick={() =>
w.updateRecord(…)}`) logs nothing more: the alert is enough.

On a document open read-only, `w.readOnly` is `true` and writes fail: a
widget that writes says so, and offers no button that can't work.

## The view after a write [#the-view-after-a-write]

The section's rows update from Grist once the write is done: the widget
re-renders with the new values, nothing to refresh. For a control that
should change at once, keep the pending value in local state until the
next update arrives.