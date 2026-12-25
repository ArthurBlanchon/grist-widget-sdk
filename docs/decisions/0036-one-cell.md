# 0036. One closed type for a cell

- **Status:** accepted; replaces [0022](./0022-declared-references-read-ids.md),
  which holds for a widget until it reads cells
- **Date:** 2026-12-25

## Context

A cell reached a widget in several forms: decoded in `records`, stored in
`fetchRows(tableId)`, a reference as what its column shows or as a row id by
the widget's declaration. Each piece of code guessed which one it held. A
hidden cell (`["C"]`), an error (`["E", …]`) and a list whose first choice is
"C" or "E" look alike once the form is lost, and most defects of the catalog's
widgets in December were a cell read or written wrong: a hidden cell written
back as text, a date a day off, a name taken for a row id.

What a real Grist answers is recorded
([`recording.json`](../../packages/core/tests/recording/recording.json)), so
each form can be judged.

## Decision

- **One closed type, `GristCell`:** a union told apart by `kind`. Only a value
  has a `value`. A hidden cell, an error, a text its column doesn't take and
  a cell not computed yet have none, so code can't take one for data.
- **A Date column holds a day,** the text `"2026-01-05"`: no clock, no time
  zone, nothing to shift. A DateTime column holds an instant and its time zone.
- **One reader,** `readGristCell(raw, type)`, for every way Grist sends a cell.
  The SDK always reads encoded, with `cellFormat: "typed"`, and with
  `expandRefs: false` beside it: a Grist before 1.7.12 ignores `cellFormat`
  and would send what a reference shows. There the column's type says what a
  list is. No option of the SDK names the form a cell travels in.
  It takes a cell too, read before its column's type was known, as a widget
  that declares no column gets them: the type then says what doesn't belong
  in the column.
- **A reference is its row's id, always,** and carries what its column shows in
  `shown`. No declaration changes what a reference reads as.
- **One text,** `gristCellText(cell, column)`, as Grist's grid writes it.
- **One inverse,** which only the SDK's writes call.
- **The reader and the text are exported before a widget uses them,** unlike
  what design rule 6 asks: the catalog's widgets each have their own today,
  and move to these one pull request at a time.
- **Rows stay plain:** `mappedRecord.Due` is a day or `null`, and
  `mappedRecord.cells.Due` is the cell behind it.

## Consequences

- The recording's test holds the reader to what Grist answers: with its
  column's type, a cell is the same however it was read, and written back
  untouched it stays as it was.
- Reading a cell wrong is a type error rather than a wrong value.
- `checkGristCell`, `encodeGristCell`, `decodeGristValue`, `encodeGristValue`,
  `isGristCellError` and `cellText` go once the catalog's widgets read cells.
- What a reference shows can't be asked with its row's id: it is a second read
  of the section, from the browser's memory. A change between the two gives a
  row the name of the one before or after it, until the next read corrects it.
