---
"grist-widget-sdk": minor
"create-grist-widget": minor
---

**A cell reads one way, whatever read it, and every write of a record goes through one door.**

What a widget gains:

- **A cell says what it holds.** `row.cells.Due` has a `kind`: a value of its type, or `empty`, `hidden` (by the access rules), `error`, `misfit` ("soon" in a Date column) or `pending`. Only a value has a `value`, so none of the others passes for data. `gristCellText(cell, column)` writes it as Grist's grid does, `gristCellValue(cell, type)` gives its plain value, and `readGristCell(raw, type)` reads one that came another way.
- **A day is a day.** A Date column gives `"2026-01-05"`: no time zone can move it to the day before.
- **A reference is its row's id, always,** and `gristCellText(row.cells.Owner)` is what its column shows.
- **A write loses nothing.** `w.updateRecord`, `w.addRecord`, `w.table` and `w.getTable(id)` refuse a value that the column doesn't take, a column that a formula computes and a hidden cell, where Grist would store text, an error, or write over what nobody saw. With `{ seen: row }`, they also refuse to write over a cell that someone changed since.
- **A write fails one way:** the promise rejects with a `GristWriteError`, whose `reason` is `"invalid"`, `"hidden"`, `"conflict"` or `"refused"`. `alert: false` leaves it to the widget to say so.

What to change. `npx create-grist-widget upgrade` lists the removed names, by file and line, and `pnpm typecheck` finds most of the rest. Three changes, marked "no error", it can't see:

- **A Date column's value** is text, not a `Date`: `Due.toLocaleDateString(…)` becomes `gristCellText(row.cells.Due)`, and a write takes `"2026-01-05"`. A DateTime column still reads and writes a `Date`.
- **`w.record`, `w.records` and `fetchRows()`** give `{ id, cells }`: `record.Price` becomes `gristCellValue(record.cells.Price)`. `mappedRecord` and `mappedRecords` stay plain values, with `cells` beside them. `fetchRows(tableId, { columnar: true })` still gives Grist's columns; the other options are gone.
- **A column declared `"Text,Ref"`** gives the row's id when the person maps a reference (no error). For the name it gave: `gristCellText(row.cells.Owner)`.
- **A reference is emptied with `null`.** `0`, which Grist stores for none, is refused, and the error says so.
- **An empty Choice** is `null`, not `""` (no error).
- **A list is written as a list:** `["urgent"]`, never `["L", "urgent"]`, which now writes two choices (no error). A number is written as a number: `"12"` is refused.
- **What `mapBack()` returns goes to `w.table` or `w.getTable(id)`,** which store it. Given to `applyActions()`, a list would become an error cell: `upgrade` lists a file that calls both.
- **`w.getTable("_grist_…")`** no longer updates Grist's own tables: `update()` and `upsert()` are refused. The schema is changed with `applyActions()`.
- **No column can be declared as `"id"` or `"cells"`,** the row's own names: the widget says so when it loads. Give the column another name; its `title` is what Grist shows.
- **An `allowMultiple` column** takes a list with a value for each mapped column, as it gives them. Another list leaves the cells as they are, and an alert names the column.
- **Removed:** `checkGristCell`, `decodeGristValue`, `isGristCellError` and `cellText` (use `readGristCell`, `gristCellValue` and `gristCellText`), `encodeGristCell` and `encodeGristValue` (give the value to a write), `tableDataToRows` (use `fetchRows`), and the types `GristRowRecord` (now `GristRow`), `GristCellCheck`, `GristDecodedValue`, `GristEncodedError` and `FetchRowsOptions`.

What people will see in the catalog's widgets, once updated: the columns Grist fills in by itself, such as "Created by" and "Created at", now show in the forms of the Record editor (with no column mapped), the Kanban board and the Gantt chart, whose settings can hide them, and in the Document template's default document.
