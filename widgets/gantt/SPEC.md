---
slug: gantt
title: Gantt chart
category: planning
status: stable
access: full
saved: by itself
csp: connect-src grist; object-src blob:
bundle-kb: 230
---

# Gantt chart

## Job

People who plan work in Grist (projects, interventions, a production
schedule, room bookings) see their tasks as bars on a timeline, in
groups, with the tasks that share a resource on one row. They move a bar
to change its dates, or drag its ends to change its length, and Grist
saves the new dates. A click on a bar opens its row in a side panel, the
same form as the Kanban board's cards, to edit any of its fields: the way
to change a date by touch or with the keyboard. The timeline shows days,
weeks or months; the widget's configuration sets the scale it opens on.

Grist has no timeline view; its forum threads asking for one count
thousands of views.

## Implementation

The reference widget's Gantt brought into the catalog, on the same
component: kibo-ui's Gantt (shadcn registry `@kibo-ui`, MIT), in
`widgets/_shared/kibo-ui/gantt/`, less what the widget doesn't use.

## Columns

| Column | Type | Required | Use |
| --- | --- | --- | --- |
| Title | Text | yes | the task's name, on its bar |
| Start | Date | yes | the first day of the task |
| End | Date | yes | its last day |
| Group | Text, Choice or Ref | no | what "Group by" starts on, unless the configuration sets a column: a section of the sidebar; a Choice column gives the group its colour |
| Sequence | Text, Choice or Ref | no | what "One row per" starts on, unless the configuration sets a column: tasks with the same value share a timeline row (a person, a machine, a room); without it, each task has its row |
| Status | Choice | no | the bar's colour, from the choice's colour in Grist |

A row without a start or an end date it can read, or that ends before it
starts, is not shown; the header says how many. Without a Group column, the
rows have no headings.

## Access

`full`: moving a bar writes the row's dates, the side panel writes and
deletes the task's row, and the Choice colours and the form's fields are
read from the columns' settings, which only full access reads. A row's
files, in the panel, are read from and added to the document's own server,
with a short-lived access token Grist gives a widget with full access. These
are the widget's only network calls; saved in the document, it also asks our
site whether a newer version is out.

## Size

Of its JavaScript (gzip), the settings' view, the same in every widget, is
about 3 KB, the screen that proposes its columns about 6 KB, and Grist's
theme, set by the SDK, about 1 KB.

## Acceptance criteria

- **AC-1** Given rows with dates, each is a bar with its title, in the
  sidebar under its group, on its sequence's row. The bar's name says its
  dates and its status, one that is hidden or an error as Grist shows it.
- **AC-2** Given no Sequence column, each task has a row of its own.
- **AC-3** Given rows of the same sequence, they share one row; those that
  have a day in common stack.
- **AC-4** Given a Status Choice with colours in Grist, each bar takes its
  status's colour, with a text colour that reads on it; without one, bars
  take the theme's colours.
  (no test: colours; proof: the real-Grist check's screenshots, on the
  demo's coloured statuses, and its axe contrast check)
- **AC-5** Given a bar moved or resized, its row's Start and End are written
  as the days it now covers, its last one included on every scale; an end
  dragged past the other stops there. However fast it is let go, the bar shows
  the dates it writes; after Escape, it writes none and goes back. Given the
  row's dates changed elsewhere (in the table, in the side panel, by an undo),
  the bar follows; put back by a formula of the document, it goes back.
- **AC-6** Given rows without a start or an end date (empty, hidden, an
  error, a text), or that end before they start, they are left out and the
  header says how many.
- **AC-7** Given the scale buttons, the timeline shows days, weeks or months,
  around the same date.
- **AC-8** Given a write that Grist refuses, the widget shows the error until
  another bar is chosen, and the bar goes back where it was; a bar already
  moved again stays there, and only its last move is answered for. Over dates
  that someone else has changed since the mouse took the bar, nothing is
  written: the bar follows the mouse until it lets go, then shows theirs, and
  the chart says so at its foot, where "Keep mine" writes the person's own over
  them (the shared frame's, proved there).
- **AC-9** Given a browser that prefers French, the widget's text and the
  timeline's dates are in French.
- **AC-10** Given a title that is HTML, it is shown as text.
- **AC-11** Given no task with dates, the widget says so, under its header
  and its settings icon.
- **AC-12** Given many tasks, every one is on the chart, reached by
  scrolling it; only the rows in view, and a margin around them, are drawn,
  so a long table keeps the chart quick.
- **AC-13** Given a default scale in the widget's configuration, the chart
  opens on it (weeks when none is set). Grist's "Open configuration" and the
  widget's settings icon open the same Settings view, the SDK's, which
  fills the widget's panel; a choice there applies at once, to the widget's
  options. Grist keeps them as a draft of the section until its own Save:
  the view says to click it, until Grist's Revert or the view closes. "Back
  to widget" and Escape close it. The scale buttons change the view only. On a
  document open read-only, the settings icon isn't shown.
- **AC-14** Given a bar clicked, or Enter or Space on it, the task's row is
  selected in Grist (linked widgets follow it) and opens in a side panel:
  the table's columns (read again each time it opens, and when Grist renames
  one or gives it another type meanwhile) in the Record editor's
  form, a link offered to open. The panel is the Kanban board's (its AC-20),
  proved there and in the Record editor. Save writes the cells changed and
  only them; Delete asks, then removes the row, and says that Grist's Undo
  brings it back; Escape and Cancel close it without writing. A drag doesn't
  open it. It stays on its task when that leaves the chart, or another row is
  selected in Grist. On a document open read-only, the panel shows the row
  without letting it change.
- **AC-15** Given the form's fields set in the Settings view (each shown or
  hidden, required, read-only, in an order), the panel shows them in that
  order, without the hidden ones, and takes the others as the Record editor
  does (its AC-17). They are the widget's options `formOrder`, `formHidden`,
  `formRequired` and `formReadOnly`, as on the Kanban board.
- **AC-16** Given any dates, the chart opens on today, or on the task nearest
  to it, in a panel shown after it was mounted too (Grist's pages on a
  phone). "Today", in the header right after the title, goes back to today.
- **AC-17** Given a narrow panel, the list takes a third of it at most, and
  drops its durations; a bar's title goes after the bar when it is too long
  for it and there is room.
  (no test: layout; proof: the real-Grist check's screenshots, at 320 px)
- **AC-18** Given the keyboard, Tab goes through the rows' names, then
  through every bar of the rows drawn, each one brought into view with a
  visible ring; Enter or Space on a row's name goes to its first bar.
  (no test: focus and scrolling; proof: AC-keyboard's real-Grist check)
- **AC-19** Given a table whose columns aren't chosen yet, the widget proposes
  a title and two dates, the second one named as an end and after the first on
  the rows, above the chart they make, as the Kanban board does (its AC-38).

- **AC-20** Given a search, the chart is made of the rows that hold the text
  in any column, whatever its case and accents; given a Choice, a Choice List,
  a Reference or a Reference List column, "Filter by" offers it, and the chart
  keeps the rows with any of the values pressed, for each of the filters added
  (the Kanban board's AC-25); a date column, the start and the end too, is
  filtered by a period or from a day to a day. The header says how many rows of how many are shown, with a
  button that shows them all again. Both are the person's own, kept in their
  browser as the Kanban board's are (its AC-26), never in the widget's
  options. Both take every column of the table, those the widget doesn't map
  too (who a task is assigned to): they are read from the table.
- **AC-21** Given the chart, the camera button opens a dialog with a 16:9
  page of it for one slide, shown to scale as it will be saved; the title,
  the line beside it and whether the day shows can be changed there and show
  at once, then the page is downloaded as an image (PNG) or copied. It holds the chart's title and the days
  the chart's tasks cover (all of them, whatever part is in view), then the chart's own
  calendar (its header, its rows, its bars: what the chart draws, the slide
  draws) with those days in the slide's width, on the finest of the three
  scales its columns stay readable at, with the groups and the rows that
  have a task there, each row's name beside it, its tasks that overlap one under another,
  on a row of several tasks each one's name in its bar or after it where it
  fits, and today's line. A
  slide holds the lines of bars that fit its height, the chart drawn smaller to hold them all, down to 0.6 of its size (25 lines with a mouse, 19 with a finger): past them, it says how many more rows there
  are, never a second slide. With a Status column, a legend under them names each status
  of the bars drawn by its colour, unless the dialog's switch takes it off.
  Two more choices of the chart's own are in the dialog. The tasks' names: beside the rows; after the bars, whole, the slide
  keeping room for them past the last day; or in the bars, cut where a bar is
  too short. Out of the rows' side, they leave its room to the timeline when
  each row holds one task. And each bar's first and last day, as on the
  chart (AC-24): nowhere, under its name, or after the bar. When the image can't be made, the widget says so.
  The image itself is the browser's, and its proof the preview document.

- **AC-22** Given a table, the header's title is its name as Grist shows it,
  after the number of its rows on the chart ("20 Works"), not the widget's own
  name; what the widget says of the rows calls them by that name or "rows",
  never "tasks". "Add to Works", in the header, opens the row's form on a new
  row, which is in the table once it is saved; a row without its days is
  counted among those the chart can't place. Not in a read-only document.
  (the table's name read in a real Grist: `use-table-name.test.ts`, and the
  preview document)

- **AC-23** Given the chart, two menus stand over the rows' names, after one
  word, "Group by", as on the Kanban board: the first chooses the column whose
  values make the sections, or none; the second, after a stroke, the column
  whose values share a row, or the title's column for a row each. Each offers the table's Text, Choice
  and Reference columns, mapped to the widget or not, shown by the section or
  not. A choice there is the person's own, kept in their browser for that
  table: nobody else's chart changes. They start on the columns set in the
  widget's configuration ("Group by", "One row per": options `groupBy` and
  `rowBy`, a column's id or "" for none), and, until one is set, on the columns
  mapped to Group and Sequence, as a document made before the menus has them.
  In a narrow list the menus keep their value and drop their words.

- **AC-24** Given "Start and end dates on the bars" in the widget's
  configuration (option `dates`: `none`, `below`, `after`; none unless set),
  each bar says its first and last day: under its name, in the bar, the rows
  then taller, both after the bar where it is too short for either; or after
  the bar, after the name when it is there, a long name cut before the days.
  The image's dialog (AC-21) starts on the same choice and draws it the same
  way, with fewer rows when they are taller.
- **AC-25** Given a Reference column, the chart shows for each row it points
  to what the column shows in Grist, written as that column writes it (a
  date, an amount). The widget's configuration has a line per Reference
  column of the table, "As in Grist" until another column of the referenced
  table is chosen there (option `refShows`, by column id): the groups, the
  rows' names, the form and the search then show that one, in this widget
  alone.

- **AC-25** Given the header's first button, before the title, the list of
  the rows' names closes, with its menus: the timeline takes its room, and
  each group's name stays, on its row of the timeline, in view as it scrolls.
  The same button opens it again. Closed is the person's own, kept in their
  browser for that table. A bar under the mouse shows that it opens: a hand,
  and a deeper shade.

## Standard criteria

The same in every catalog widget ([ADR 0018](../../docs/decisions/0018-standard-criteria.md)).

- **AC-volume** Given 5,000 rows, the widget renders them with at most 3,000 DOM nodes.
- **AC-keyboard** Tab reaches the widget's controls without getting stuck, and the page passes axe after it.
- **AC-narrow** The widget fits a 320 px side panel and a 1,280 px page, without scrolling sideways.
- **AC-readonly** On a document open read-only, the widget shows its data, and if it writes, it says why it can't.

## Out of scope

Planned for a later version, with the roadmap's modes:
- dependencies between tasks, and milestones;
- the resources mode (a row per person, with their load).

## Demo data

A renovation project: about twenty tasks in four groups (Design, Permits,
Works, Handover), on five teams as sequences, with a Status choice
(Planned, In progress, Done, Late) coloured in Grist.
