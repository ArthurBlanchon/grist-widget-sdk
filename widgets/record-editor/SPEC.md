---
slug: record-editor
title: Record editor
category: data-entry
status: beta
access: full
saved: by itself
csp: connect-src grist; object-src blob:
bundle-kb: 185
---

# Record editor

## Job

People who enter or correct data in Grist (a client file, an order, an
intervention report) edit the selected row in a form instead of a grid
row: one field per column, each typed by its Grist column (a list of
choices, a date picker, a picker of the referenced rows), with Save and
Cancel. They also add a row from the same form.

Grist's own card view edits cells one at a time and saves each at once;
Grist Forms only add rows, and only from a public link. This is the form
inside the document, for people who already have access to it.

It follows the row selected in another section of the page (SELECT BY in
its panel, Data): while its section follows none, it says so.

## Columns

| Column | Type | Required | Use |
| --- | --- | --- | --- |
| Fields | Any, several columns | no | the columns the form shows, in this order. Up to version 0.3.0, map at least one; from 0.4.0, with none mapped, the form shows every column of the table, chosen and ordered in the widget's settings |

Each field takes its type, label, choices and referenced table from its
Grist column, read with `listColumns`, and again after each write (Grist
gives a new column its type with its first value) and when the rows show that
one was renamed, or that its cells are of another kind.

| Grist type | Field |
| --- | --- |
| Text, Any | a text box, of several lines when the column wraps or the text has several |
| Numeric, Int | a box, read as Grist's own cell reads what is typed: in the document's locale, with or without a currency or a percent sign |
| Bool | a switch |
| Date | a date picker |
| DateTime | a date and time picker, in the column's time zone |
| Choice | a list of the column's choices |
| ChoiceList | a toggle for each of the column's choices |
| Ref | a list of the referenced table's rows, by the column they show |
| Attachments | the row's files, added and removed |
| RefList | the rows it points to, each with a button that takes it out, and a list of the table's other rows to add one |
| Formula columns | shown, not editable |

## Access

`full`: it writes the row, and reading the columns' types, choices and
referenced tables needs Grist's metadata tables, which only full access
reads. A row's files are read from, and added to, the document's own
server, with a short-lived access token Grist gives a widget with full
access. These are the widget's only network calls; saved in the document, it
also asks our site whether a newer version is out.

## Size

The files field is about 19 KB of its JavaScript (gzip): a file opens large in
shadcn's Dialog (Base UI). Reading what is typed as Grist does is about 3 KB.

## Acceptance criteria

- **AC-1** Given mapped fields and a selected row, the form shows one field
  per mapped column, in the mapping's order, labelled with the column's
  label and holding the row's values.
- **AC-2** Given a Choice, ChoiceList, Bool, Date or Ref column, its field
  is a list of the column's choices, a toggle per choice, a switch, a date
  picker, or a list of the referenced rows by the column they show, or by
  their numbers when the access rules hide it: the row the cell refers to
  keeps the name the cell shows. A RefList column's field names each row
  the cell points to the same way, with a button that takes it out, and
  lists the table's other rows to add one.
- **AC-3** Given a formula column, its value is shown and cannot be
  edited. It reads as in Grist's grid: a date and a number in
  the column's own format (a date and time on the column's clock), a
  reference as what its column shows for the row.
- **AC-4** Given edited fields, Save writes only the changed ones to the
  row, each encoded for its column's type, in one action (one undo in
  Grist). A text keeps its line breaks, in a column that doesn't wrap too.
- **AC-5** Given edited fields, Cancel puts back the row's values.
- **AC-6** Given a number field holding something that is not a number in the
  document's locale (or not a whole number for an Int column), or a date
  outside the years 1 to 9999, the field says so and Save is disabled. So
  does a date or a time half filled, or a day that doesn't exist (02/31):
  it is never saved as an empty cell. A field left as it was never blocks
  Save, whatever it holds (text in a number or a date column).
- **AC-7** Given unsaved edits, when another row is selected and then the
  first one again, the edits are still there, marked as not saved. Only a
  date left half typed isn't: its field shows the row's again. A row being
  saved doesn't hold back another one's Save, and what is typed in it
  meanwhile stays, for the next Save.
- **AC-8** Given New, the form is empty; Save adds the row and selects it.
- **AC-9** Given a save that Grist refuses, the widget says why, once,
  beside Save, or under the field when it is that field's; the edits stay.
- **AC-10** Given a browser that prefers French, the widget's text is in
  French.
  (no test: copy, and the language is picked once for every widget, a
  French dictionary missing a key failing the typecheck; proof:
  `packages/core/tests/app/messages.test.tsx` and
  `widgets/_shared/i18n.test.ts`)
- **AC-11** Given a DateTime column, its field shows and writes the time in
  the column's time zone, not the browser's.
- **AC-12** Given no selected row, or an empty table, the widget says so and
  offers New and its settings. Given several rows selected at once, by a
  click on a chart's bar, it shows the first.
- **AC-13** Given no column mapped to Fields, the form shows every column
  of the table, read from the table itself, in the order set in the
  settings and without the fields hidden there; Save writes the cells
  changed, and only them. When the columns can't be read, the form and the
  settings say so.
- **AC-14** Given no column mapped to Fields, the Settings view (the
  widget's settings icon, or Grist's "Open configuration") shows or hides
  each field and moves it up or down, for everyone; with Fields mapped, it
  says the mapping decides.

- **AC-15** Given an Attachments column, its field shows the row's files,
  each with its name, an image as its thumbnail (the first twelve, the rest
  when asked). A file opens large: an image or a PDF, each with its
  download, or a link to download another type, with the next and the
  previous a key away. Files are added
  by a button, a drop or a paste, and uploaded to the document at once; a
  file is removed by its button. The cell changes on Save, with the other
  fields, and Save waits for a file on its way, which Cancel drops. A file
  added to a row stays that row's when another row is shown before its
  upload ends, and none is offered to add before the row's files are read.
  An upload Grist refuses names its file. A document open read-only, or a
  formula's files, shows them, with nothing to add or remove. In a widget saved in the
  document, whose frame shows no PDF, a PDF is offered to download.
- **AC-16** Given a cell the document's access rules hide from the person,
  the form says so in place of its field, whatever its column's type; there
  is nothing to edit, and Save never writes it.
- **AC-17** Given columns set as required or read-only in the Settings view
  (the widget's options `formRequired` and `formReadOnly`), a required field
  says so, and a save with it left empty, in a new row or once emptied,
  writes nothing and goes to it; a read-only field is shown as in AC-3. Both
  apply with Fields mapped too. The settings offer neither where it would do
  nothing: a field hidden from the form, and, for required, one that is
  read-only or a switch, which is never empty.
- **AC-18** Given a field someone else changed in Grist while it was being
  edited, Save writes nothing and the field shows both values, theirs as the
  cell holds it now: the person takes theirs or keeps their own, then saves
  again. Long values scroll, and the choice stays in sight. A field nobody
  touched follows the row.
- **AC-19** Given a cell that holds what its column doesn't take (a text in a
  date column), its field says what it holds. It stays as it is until the
  field is changed or emptied: a text in a switch isn't "no".
- **AC-20** Given a row added that the section doesn't show, since it shows
  those of a client selected beside it, or of a filter, the form stays on that
  row and says so: Grist fills in the client in its own card only, and doesn't
  tell a widget which one is selected. Once the section shows the row, it is
  selected.

## Standard criteria

The same in every catalog widget ([ADR 0018](../../docs/decisions/0018-standard-criteria.md)).

- **AC-volume** Given 5,000 rows, the widget renders them with at most 3,000 DOM nodes.
- **AC-keyboard** Tab reaches the widget's controls without getting stuck, and the page passes axe after it.
- **AC-narrow** The widget fits a 320 px side panel and a 1,280 px page, without scrolling sideways.
- **AC-readonly** On a document open read-only, the widget shows its data, and if it writes, it says why it can't.

## Out of scope

Planned for a later version:
- conditional fields (shown when another field has a value), set in the
  widget's options;
- the multi-step mode (a wizard of several pages).

Not planned:
- a public form for people outside the document: Grist Forms does it.

## Demo data

Interventions: a table of about twenty interventions (title, a Status
choice, a Priority choice, a date, a done switch, hours as a number, notes,
a reference to a Technicians table, files on two of them: drawings and a PDF
report), and a Technicians table of five names. The public demo shows no
file: its document carries no attachment.
No column is mapped to Fields: the demo is the widget as it is first added,
every column in the form, so the real-Grist check runs that mode, and reads
the files from a real Grist under the widget's CSP.
