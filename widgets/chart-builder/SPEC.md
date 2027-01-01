---
slug: chart-builder
title: Chart builder
category: visualisation
status: stable
access: read table
saved: on a click
bundle-kb: 330
---

# Chart builder

## Job

People who follow figures in Grist (sales by month, hours by project,
budget by category) chart them beyond Grist's own charts: stacked bars,
bars and lines together, areas, pie, radar. They pick the kind of chart
and how rows are totalled in the widget's settings, and the chart has the
whole panel.

## Implementation

Charts use shadcn's chart component (Recharts, MIT) in
`widgets/_shared/ui/chart.tsx`, so their colours are the theme's
`--chart-1` to `--chart-5`, light and dark, like every other widget.

## Columns

| Column | Type | Required | Use |
| --- | --- | --- | --- |
| Label | Any | yes | the categories: rows with the same label are one point of the chart |
| Values | Numeric or Int, several columns | yes | the numbers charted, a series each, named after their column |
| Series | Any, several columns | no | what the "Group Y" and "Group X" menus offer beside Label: the categories, or a series for each value of the one picked |

## Access

`read table`: it only reads the rows. The kind of chart and the total are
saved in the widget's options, and a click filters the linked views, which
needs no more.

Grist tells the names of its columns and their number formats (`18 400 €`,
`12 %`) only to a widget with full access. The chart keeps both with its
settings when it has that access for a moment: for the columns it proposes at
first, and at a click on **Save in the document** or **Return to its address**.
After a change, or for columns chosen in Grist's panel, give it that access and
click the one its settings end with.

Everyone who can open the document can read those settings, and so can anyone
with the link of a form it publishes. So a column that an access rule can hide
from someone has its id for a name (`Net_revenue` is "Net revenue") and plain
numbers, and so has every column while a form is published, or once someone who
isn't shown the rules has saved the chart. To have the names all the same, leave
the chart full access: it then reads them itself. After a rule or a form is
added, until the next save, the ids of the table and the column, the label and
the number format stay readable, never the values.

To keep the columns it proposes at first, it asks for full access once, in
Grist's panel: that one write also saves it in the document, and sets its access
back to `read table`. Refused, the same columns can be chosen in that panel,
just below.

## Size

Recharts is about half of its JavaScript.
3.11 added 16 KB: its store now always loads the zoom reducers, and it adds
a theme and a fill layer, for every chart. The settings' view, the same in
every widget, is about 10 KB: it draws and checks any kind of setting, and
reads a number typed as Grist does. The screen that proposes its columns is
about 6 KB.

## Acceptance criteria

- **AC-1** Given rows, they are grouped by label, in order of first
  appearance unless their column has an order of its own (AC-27), and each series is the sum of its numbers in the group. A
  label is its cell as Grist writes it, a reference by what its column
  shows, a date and time by its day on its column's clock. Two rows of the
  other table under one name stay two: "Dupont" and "Dupont (2)".
- **AC-2** Given a total chosen in the settings, a series is the average, the
  count, the smallest or the largest of its numbers instead of their sum.
- **AC-3** Given several Values columns, each is a series named after its
  column (its label in Grist with full access, else the one kept with the
  widget's settings the last time it had that access, else its id,
  underscores read as spaces: `Net_revenue` is "Net revenue"), in the
  theme's next chart colour, and in the columns' order in the legend and the
  tooltip.
- **AC-4** Given a chart chosen in the settings, it is drawn as bars, stacked
  bars, lines, areas, bars and lines, a pie or a radar. A stack puts its
  negative numbers under the axis.
- **AC-5** Given a change of chart or of total in the settings, which the
  widget's settings icon and Grist's "Open configuration" open, it shows at
  once and is saved in the widget's options, the same for everyone.
- **AC-6** Given a chart, its data is also a table that screen readers
  read.
- **AC-7** Given a blank label, its rows are in a "(blank)" point.
- **AC-8** Given no rows, the widget says what to map, and its settings
  icon stays.
- **AC-9** Given a browser that prefers French, the widget's text and
  numbers are in French.
  (no test: copy, and the language is picked once for every widget, a
  French dictionary missing a key failing the typecheck, the numbers
  written by `Intl.NumberFormat` in that language; proof:
  `packages/core/tests/app/messages.test.tsx` and
  `widgets/_shared/i18n.test.ts`)
- **AC-10** Given a label that is HTML, it is shown as text.
- **AC-11** Given many categories, every row still counts:
  - in a line, an area or a combined chart, or with dates or numbers as
    labels, past 120 categories, neighbours are put together, in order,
    under "first – last";
  - otherwise, past 30 categories, the chart shows the 29 largest by the
    first series' value (sign aside) and the others as one "Other", a
    category already named so included;
  - in a pie, past six, the five largest and "Other". Each has a colour of
    its own, the theme's five then grey, its name and its number in the
    legend. A negative total is no part of a whole: those are not drawn,
    and the legend's last line gives their sum.

  Put-together categories are aggregated from their rows' numbers (an
  average stays an average of the rows).
- **AC-12** Given a Values cell that isn't a number (hidden by the access
  rules, an error, a text), the widget says how many it leaves out of the
  totals and what they show; a group without a number, empty cells
  included, has no total, rather than a zero: a line joins the totals it
  has, with a point on each, so that the gap is seen however many there are.
  A label that is hidden or an error is a category named as Grist shows it
  (`CENSORED`, `#DIV/0!`), and the widget says how many rows have one.
- **AC-13** Given an average or a count, each series says so after its name
  ("Revenue, average"), in the legend, the tooltip and the table for screen
  readers, and under a pie, whose legend is its slices. A sum says nothing.
- **AC-14** The chart has the page's header, as the Gantt and the board
  have: its title, then the Image button and the settings icon. It is there
  while the rows are read, and nothing lies over the chart.
  (no test: layout; proof: the real-Grist check's screenshots)
- **AC-15** The categories' names don't overlap. Under a chart they are
  side by side where all fit, on two lines if need be, else slanted, else one
  in so many; a name
  past 24 letters lays the bars down, their names beside them. A radar
  shows 12 at most, 8 when one takes two lines. The tooltip and the table have each one whole.
  Numbers have their language's separators everywhere, and the format of
  their column (currency, percent, decimals), known and kept as its label is,
  under the ids of the table and the column: one renamed since has neither. The axis has it when every series does, without decimals that say nothing. A
  count, and a column without a format, are plain numbers.
  (no test: layout; proof: the real-Grist check's screenshots)

- **AC-16** Given views linked to the chart, which Grist offers in "Select
  by", a click anywhere in a category's part of the chart shows its rows
  alone there: all of them, those of "Other" and of neighbours put together
  included. What is drawn of it stands out, the rest fades. The same click
  again, or Escape, gives every row back; a chart opens with every row.
- **AC-17** Given an edit, the choice follows its label, or the row of the
  other table it is: the linked views show the rows it has now. Once no row has it, every row is back.
- **AC-18** Each category is a button, with its name, its numbers and
  whether it is chosen for a screen reader. Tab reaches one, the arrows,
  Home and End the others, Enter or Space chooses. The one with the focus
  is outlined, and its numbers show away from it.
- **AC-19** Given a chart of a summary table, a category can't be chosen:
  Grist would take its rows' ids for those of the linked view's table, and
  show other rows.
- **AC-20** Given a table whose columns aren't chosen yet, the widget proposes
  numbers worth adding up and what to group them by, above the chart they
  make, as the Kanban board does (its AC-38). "Use these columns" asks for full
  access in Grist's panel, and says why and what to click there. Once given, the
  columns are kept with no other click, and the widget has `read table` again.
  "Change the columns" takes the request away. When they can't be kept even
  then, the widget says that it still has full access, and where to lower it.
- **AC-21** Given a chart, the camera button opens a dialog with a 16:9
  page of it for one slide, shown to scale as it will be saved; the title,
  the line beside it and whether the day shows can be changed there and show
  at once, then the page is downloaded as an image (PNG) or copied. It holds the series' names as its title,
  the categories' column beside it, then the chart and its legend, without
  the chosen category's veil. When the image can't be made, the widget says so.
  (no test: the browser draws the image; proof: the preview document)

- **AC-22** Given a search, the chart is of the rows whose category holds the
  text; given "Filter by", of the rows with the categories pressed, or within
  a period when the categories are dates, as on the Kanban board (its AC-25).
  With full access, the section's other choice, reference and date columns
  filter too. The header says how many rows of how many are charted. Both are
  the person's own, kept in their browser, never in the widget's options.

- **AC-23** Above the chart, "Group Y [series] / [measure]" and "Group X
  [categories]" say what it is of, with the menus of the Gantt and the board.
  The series and the categories are picked among the Label and the Series
  columns, never the same one; the categories start on Label, the series on
  "None". With a series picked, the chart is of one measure, a series for each
  of that column's values, in order of first appearance, "(blank)" for the rows
  without one; past 10, the 9 with the most rows and "Other". The measure is
  the rows' count, or the sum, average, minimum or maximum of one Values
  column ("Sum of Budget"); while nothing splits them, the menu also has every
  Values column at once, under their names ("Days, Budget and Load", two then
  how many more past three), as the settings total them: where it starts. A pie has no
  series. The three are the person's own, kept in their browser, never in the
  widget's options.

- **AC-24** Beside the title, a menu picks the chart's format, the person's
  own too; the settings' is where everyone starts. "Pivot table" writes the
  same numbers in a table, a row for each series and a column for each
  category.

- **AC-25** The chart never asks for full access by itself. Its settings say
  that the menus offer the mapped columns, and how to give it full access in
  Grist's panel; once it has it, the menus offer every column of the table,
  numbers as measures and the others as series or categories, and the
  settings say so.

- **AC-26** "Group X" has two menus: the first, "None" at first, picks a
  column that makes a small chart for each of its values, side by side in a
  grid, each under its value's name; the second is the horizontal axis. The
  small charts have the same categories, series, colours and numbers' axis,
  and one legend under them; past 10 values, the 9 with the most rows and
  "Other". The grid has as few rows as its width takes, each as full as the
  others: four charts are two and two, never three and one. The image of the
  chart shows the same grid.

- **AC-27** Categories, series and small charts follow their column's own
  order: dates by day, numbers by size, a Choice column's choices as Grist
  lists them (with full access, or once kept with the settings), a value that
  isn't among them after, a blank last. A text or a reference keeps the order
  of first appearance.

- **AC-28** With full access, a Choice column is a measure too, by the place
  of its choices: "Minimum of" and "Maximum of" alone, a sum or an average of
  choices meaning nothing. The numbers' axis then names the column's choices,
  in their order, one at each step, and the tooltip and the table say the
  choice. A value that isn't one of the column's choices isn't counted.

- **AC-29** A scatter draws points by two measures: the one of "Group Y" up,
  and one picked in the second menu of "Group X" across, which starts on the
  next mapped number. With a series picked, a point for each of its values, in
  its colour; with "None", a point for each row, 1,000 at most, the widget
  saying how many more aren't drawn. The small charts share both axes.

- **AC-30** The settings say where the series, the measure, the small charts
  and the horizontal axis start, for everyone, among what the menus offer;
  they are saved in the widget's options. A person's own pick in a menu comes
  over it, in their browser alone.

## Standard criteria

The same in every catalog widget ([ADR 0018](../../docs/decisions/0018-standard-criteria.md)).

- **AC-volume** Given 5,000 rows, the widget renders them with at most 3,000 DOM nodes.
- **AC-keyboard** Tab reaches the widget's controls without getting stuck, and the page passes axe after it.
- **AC-narrow** The widget fits a 320 px side panel and a 1,280 px page, without scrolling sideways.
- **AC-readonly** On a document open read-only, the widget shows its data, and if it writes, it says why it can't.

## Out of scope

Later:
- the heat map and colour scales, the roadmap's other asks;
- sorting the categories, and charting dates on a time axis.

Not planned:
- charts Grist draws already (its own chart widget covers the simple
  ones).

## Demo data

Sales: about sixty rows of a month as label, with revenue and costs as
two Values columns.
