---
slug: chart-builder
title: Chart builder
category: visualisation
status: beta
access: read table
bundle-kb: 267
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

## Access

`read table`: it only reads the rows. The kind of chart and the total are
saved in the widget's options, which needs no more. A series is named
after its column's id (`Net_revenue` reads "Net revenue"): Grist gives a
column's label only to a widget with full access. Where someone gives it
that access, the names are the labels.

## Size

About 265.4 KB of JavaScript (gzip), budget 267 KB: Recharts is half of it.
3.11 added 16 KB: its store now always loads the zoom reducers, and it adds
a theme and a fill layer, for every chart. The settings' view, the same in
every widget, is about 10 KB: it draws and checks any kind of setting, and
reads a number typed as Grist does.

## Acceptance criteria

- **AC-1** Given rows, they are grouped by label, in order of first
  appearance, and each series is the sum of its numbers in the group. A
  label is its cell as Grist writes it, a reference by what its column
  shows, a date and time by its day on its column's clock.
- **AC-2** Given a total chosen in the settings, a series is the average or
  the count of its numbers instead of their sum.
- **AC-3** Given several Values columns, each is a series named after its
  column (its label in Grist with full access, else its id, underscores
  read as spaces), in the theme's next chart colour.
- **AC-4** Given a chart chosen in the settings, it is drawn as bars, stacked
  bars, lines, areas, bars and lines, a pie or a radar.
- **AC-5** Given a change of chart or of total in the settings, which the
  widget's settings icon and Grist's "Open configuration" open, it shows at
  once and is saved in the widget's options, the same for everyone.
- **AC-6** Given a chart, its data is also a table that screen readers
  read.
- **AC-7** Given a blank label, its rows are in a "(blank)" point.
- **AC-8** Given no rows or no Values column, the widget says what to map.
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
    category already named so included.

  Put-together categories are aggregated from their rows' numbers (an
  average stays an average of the rows).
- **AC-12** Given a Values cell that isn't a number (hidden by the access
  rules, an error, a text), the widget says how many it leaves out of the
  totals and what they show; a group with no number beside them has no
  total, rather than a zero, and a line joins the totals it has. A label that isn't a value is a category
  named as Grist shows it (`CENSORED`, `#DIV/0!`).
- **AC-13** Given an average or a count, each series says so after its name
  ("Revenue, average"), in the legend, the tooltip and the table for screen
  readers, and under a pie, which has no legend. A sum says nothing.
- **AC-14** The settings icon is over the chart's bottom right corner: it
  takes no room from the chart, and covers neither what it draws nor its
  legend, which goes to the line where the panel is narrow.
  (no test: layout; proof: the real-Grist check's screenshots)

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
