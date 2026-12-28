---
slug: bulk-editor
title: Bulk editor
category: data-entry
status: beta
access: full
saved: by itself
bundle-kb: 165
---

# Bulk editor

## Job

People who update many rows at once (close every task of a finished
project, set a status on a filtered list, assign a batch of tickets) pick
a column and a value, and the widget sets it on every row the section
shows, after a confirmation that says how many rows change. It is one
action in Grist, and the widget can undo it.

Grist copies a value down a selection, but not onto the rows a filter
shows across a long table, and not with a count and a confirmation.

## Columns

| Column | Type | Required | Use |
| --- | --- | --- | --- |
| Target | Any | yes | the column to set; its field is typed by the column (choices, a switch, a date…) |

The rows are the ones the section shows: its filters choose them.

## Access

`full`: it writes the rows, the column's type and choices are read from
Grist's metadata, and the table is read before a change, for its Undo.

## Acceptance criteria

- **AC-1** Given a mapped column, its new value is entered in a field typed
  by the column: its choices, a switch, a date, a number, the rows a
  reference can point to. No reference is set before they are read; when
  they can't be, the widget says so, with a way to try again. Mapping
  another column starts again: nothing typed for the first is offered for
  it.
- **AC-2** Given a value, the widget says how many of the section's rows
  it would change; rows that already have it are left out, and a text in a
  toggle or a date column is no value it has. It counts on what the
  section's cells hold, and again when one changes. When a cell
  isn't what the count was made on (someone changed it at that moment),
  nothing is written and the widget says so. A row whose cell the document's
  access rules hide from the person is never written, and the widget says
  how many are left out.
- **AC-3** Given Apply, the widget asks to confirm, naming the column, the
  value as the cells will hold it and the number of rows; Cancel changes
  nothing.
- **AC-4** Given the confirmation, the rows are written in one action (one
  undo in Grist), each cell encoded for its column.
- **AC-5** Given a change made, Undo puts back what every row's cell held
  (a reference's row, a time with its seconds, text in a date column), in
  one action, on the column it changed: it is not offered once another
  column is mapped. A cell that no longer holds what the change left in it
  (Grist may store another value than the one typed) was changed since: it
  is left as it is, and the widget says how many are. When the table can't
  be read just after the change, the widget says the change is made, without
  an Undo.
- **AC-6** Given a number column and something that Grist's own cell would
  not read as a number, in the document's locale ("1,234" is 1234 in an
  English document, 1.234 in a French one), or a date outside the years 1 to
  9999, the widget says so and can't apply it.
- **AC-7** Given a formula column, the widget says it can't be set.
- **AC-8** Given a write that Grist refuses, the widget shows the error. Given
  a mapped column that is no longer in the table, or columns that can't be
  read, it says so, beside an error already shown, and its settings stay in
  reach: a newer version is installed there.
- **AC-9** Given a browser that prefers French, the widget's text is in
  French.
  (no test: copy, and the language is picked once for every widget, a
  French dictionary missing a key failing the typecheck; proof:
  `packages/core/tests/app/messages.test.tsx` and
  `widgets/_shared/i18n.test.ts`)
- **AC-10** Given every row already holding the value, the widget says so
  and writes nothing.

## Standard criteria

The same in every catalog widget ([ADR 0018](../../docs/decisions/0018-standard-criteria.md)).

- **AC-volume** Given 5,000 rows, the widget renders them with at most 3,000 DOM nodes.
- **AC-keyboard** Tab reaches the widget's controls without getting stuck, and the page passes axe after it.
- **AC-narrow** The widget fits a 320 px side panel and a 1,280 px page, without scrolling sideways.
- **AC-readonly** On a document open read-only, the widget shows its data, and if it writes, it says why it can't.

## Out of scope

- Setting several columns at once, or values computed per row: a formula
  column does it.
- Deleting rows.

## Demo data

Tasks: about thirty tasks with a Status choice (To do, Doing, Done), an
owner and a due date.
