---
slug: grouped-view
title: Grouped view
category: visualisation
status: beta
access: read table
saved: on a click
bundle-kb: 151
---

# Grouped view

## Job

People who follow a table by category (orders by status, expenses by
month, tickets by team) see its rows grouped by a column's value, with
collapsible groups, a count and a total per group. With a second column
it becomes a pivot table: the groups down, that column's values across,
and a total in each cell.

Grist groups rows only through summary tables, which are a new table per
grouping. Its official pivot widget has not been maintained since 2024.
This view groups the rows that the section shows, and follows its
filters. Clicking a group or a cell filters the widgets linked to it down
to those rows.

## Columns

| Column | Type | Required | Use |
| --- | --- | --- | --- |
| Group | Any | yes | the value rows are grouped by, down the side; a list cell counts under each of its values |
| Label | Any | no | what each row shows inside its group |
| Across | Any | no | mapped, the view is a pivot table: this column's values across the top |
| Value | Numeric or Int | no | the number totalled in each group or cell; without it, rows are counted |

Grouped by a reference column, a group is named by what the column shows.

## Access

`read table`: it only reads the rows, and filters the linked widgets.
The chosen total is saved in the widget's options, which needs no more.

## Acceptance criteria

- **AC-1** Given rows, they are grouped by their Group value, one group per
  value, in order (numbers by value, then text alphabetically, dates by
  day), each with its count. A group is named as Grist's cell shows its
  value: `2026-11-04` (a date and time too: it groups by its day on its
  column's time zone, where its label reads it), a number with the
  document's decimal mark, what a reference's column shows; a toggle is Yes
  or No.
- **AC-2** Given rows with a blank Group value, they are in a "(blank)"
  group, listed last.
- **AC-3** Given a mapped Value, each group shows its sum; the widget's
  settings give the average, the minimum or the maximum instead, for
  everyone, saved in its options.
- **AC-4** Given a group, it collapses and expands; expanded, it lists its
  rows by their Label, written the same way (a date and time with its
  time), each with its Value as Grist shows it.
- **AC-5** Given a row in a group, clicking it selects it in Grist.
- **AC-6** Given a group, clicking its total filters the linked widgets to
  its rows; clicking it again shows them all.
- **AC-7** Given a mapped Across column, the view is a table: groups down,
  Across values across, the total of each cell, and totals for each row,
  each column and the whole.
- **AC-8** Given a pivot cell, clicking it filters the linked widgets to
  its rows.
- **AC-9** Given a list cell (ChoiceList) as Group, the row counts under
  each of its values.
- **AC-10** Given a browser that prefers French, the widget's text is in
  French and its numbers are written the French way.
  (no test: copy, and the language is picked once for every widget, a
  French dictionary missing a key failing the typecheck, the numbers
  written by `Intl.NumberFormat` in that language; proof:
  `packages/core/tests/app/messages.test.tsx` and
  `widgets/_shared/i18n.test.ts`)
- **AC-11** Given a Group value that is HTML, it is shown as text.
- **AC-12** Given no rows, the widget says so.
- **AC-13** Given many groups, rows or Across values, the widget shows
  some at a time, each with a button for the next, which says how many
  are not shown: 50 groups (in a pivot too), the first 10 rows of an open
  group, then 50 more at a time, and 20 Across values. Totals count every
  row.
- **AC-14** Given a cell that isn't a value (hidden by the access rules, an
  error, a text in the Value column), it is shown as Grist shows it
  (`CENSORED`, `#DIV/0!`), as a group's name, a row's label or its value,
  and the widget says how many Value cells its totals leave out.
- **AC-15** Given an average, a minimum or a maximum, the widget says which,
  next to the count of rows ("40 rows · Average"). A sum says nothing.

- **AC-16** Given a summary table, the totals don't filter the linked
  widgets: Grist would take its rows' ids for those of the linked widget's
  table, and show other rows. A row still moves Grist's cursor, which the
  linked widgets follow to its rows.

## Standard criteria

The same in every catalog widget ([ADR 0018](../../docs/decisions/0018-standard-criteria.md)).

- **AC-volume** Given 5,000 rows, the widget renders them with at most 3,000 DOM nodes.
- **AC-keyboard** Tab reaches the widget's controls without getting stuck, and the page passes axe after it.
- **AC-narrow** The widget fits a 320 px side panel and a 1,280 px page, without scrolling sideways.
- **AC-readonly** On a document open read-only, the widget shows its data, and if it writes, it says why it can't.

## Out of scope

- Grouping by several columns at once (groups within groups), and by date
  parts (month, year): a formula column does it today.
- Charts: the Chart builder draws them.

## Demo data

Expenses: about forty rows with a category, a month, a person as label,
and an amount.
