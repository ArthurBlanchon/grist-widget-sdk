---
slug: kanban-board
title: Kanban board
category: visualisation
status: stable
access: full
saved: by itself
csp: connect-src grist; object-src blob:
bundle-kb: 241
---

# Kanban board

## Job

People who track work in a Grist table (a team's tasks, a hiring pipeline,
support tickets) see each row as a card in its status's column, and move it
on by dragging it or with the arrow keys. Grist has no board view of its
own: Card Lists filtered by status are the usual workaround, without moving
cards.

## Columns

| Column | Type | Required | Use |
| --- | --- | --- | --- |
| Title | Text | yes | the card's title |
| Status | Choice, Text, Ref | yes | the card's column, until a person or the settings pick another (AC-42); moving a card writes it. A Choice column's choices are the columns, in their order and colours; a Reference column's table gives them, one per row |
| Notes | Text | no | a few lines under the title |
| Position | Numeric | no | the card's place in its column, smallest first; moving a card writes it |
| Fields | Any, several columns | no | more of the row on the card, each shown by its type |
| Due | Date, DateTime | no | the card's due date; a card past it is marked overdue |
| Color | Choice | no | the card's colour, from this column's choice; without it, from its Status choice |
| Lane | Choice, Text | no | a second grouping, until a person or the settings pick another, or none (AC-43): the cards in rows (swimlanes) across the columns; a card moves within its lane, and changes lane in its form |

## Access

`full`: moving a card writes its Status (and its Position, when mapped), and the column order is saved in
the widget's options. Cards are added, edited and deleted from the board, each a row
of the table. A row's files, in the panel, are read from and added to the
document's own server, with a short-lived access token Grist gives a widget
with full access. These are the widget's only network calls; saved in the
document, it also asks our site whether a newer version is out.

## Size

Of its JavaScript (gzip), the virtualized columns (TanStack
Virtual, MIT) are about 11 KB, the card's side panel (shadcn's
Sheet, a Base UI Dialog) about 16 KB, the panel's files field about 3 KB,
reading what is typed in the panel as Grist does about 3 KB, the settings'
view, the same in every widget, about 3 KB, the screen that proposes its
columns about 6 KB, and Grist's theme, set by the SDK, about 1 KB.

## Acceptance criteria

- **AC-1** Given rows with statuses, when the widget opens, each row is a
  card in the column of its status, the columns in the saved order first,
  then in the order rows use them. Given a Choice Status, the columns are
  "No status" (when a row has none), then its choices in their order, a
  choice no row uses included, then any status that is not a choice, marked
  "Not a choice"; a saved name that is neither a choice nor used is left out.
  A status is read and written to the letter, a space at its end included.
- **AC-2** Given a card, when it is moved to the next column (Alt with the
  right arrow key, Space then the right arrow key, or drag and drop), its
  row's Status becomes that column's. A drag
  carries the card's title as data, so it starts in Chrome on Android.
- **AC-3** Given a card, when it is clicked, its row becomes the selected
  row, so linked widgets follow.
- **AC-4** The board adds no column itself: its columns are the Status
  column's choices, or the referenced table's rows, added in Grist, and the
  values the cards hold. A column that the board added before, saved in the
  widget's options, stays shown, though no card is in it.
- **AC-5** Given the columns put in another order in the widget's settings,
  by touch, by mouse or with the keyboard, the board follows it, for
  everyone. The board itself has no button for it.
- **AC-6** Given a browser that prefers French, the widget's text is in
  French. (no test: the language is picked once for every widget, and a
  French dictionary missing a key fails the typecheck; proof:
  `packages/core/tests/app/messages.test.tsx` and
  `widgets/_shared/i18n.test.ts`)
- **AC-7** Given a card whose title is HTML, it is shown as text, never
  rendered.
- **AC-8** Given an empty table and no saved columns, a message says rows
  will appear here.
- **AC-9** Given a column of more than 50 cards, it renders the cards as
  they scroll into view, every one reachable without a "Show more": the card
  selected in Grist and the card Tab stops on are always rendered, the
  selected card is scrolled into view when the selection changes, and the
  keyboard reaches any card. A screen reader hears the column's full count.
  Given more than 20 statuses, the board shows the first 20 columns and says
  how many more there are.
- **AC-10** Given a card moved with the arrow keys, the keyboard stays on it
  in its new column, and a screen reader is told where it went once Grist
  has taken the move. A card's name, as a screen reader reads it, holds its
  title, its notes and its column.
- **AC-11** Given a Choice Status whose choices have colours in Grist, each
  column is tinted with its choice's fill, with a dot by its name in the
  choice's text colour (its fill when it sets none); a choice without a
  colour is grey. Given statuses with no colour at all (a Text or a
  Reference status, or choices left uncoloured), the columns take the
  theme's categories in turn, so they still tell apart. That is Auto, the
  default: the widget's settings set a column to one of the theme's six
  colours, or to none, saved in the widget's options for everyone.
  (no test: colours; proof: the real-Grist check's screenshots, on the
  demo's coloured choices)
- **AC-12** Given two of the widget's fields mapped to the same column, the
  widget says so: Grist can't tell which field a write to that column is
  for, and drops it.
- **AC-13** Given a mapped Position, each column's cards are in Position
  order, cards without one last. A card dropped on the upper half of
  another goes just before it, on the lower half just after it, and on a
  column's empty space at its end. It gets a Position between its
  neighbours', so no other row is rewritten, and its status is written only
  when it changes.
- **AC-14** Given a mapped Position and a focused card, Alt with the up or
  down arrow key moves it one place in its column. The keyboard stays on it,
  and a screen reader is told.
- **AC-15** Given the selected card, a "Move to…" menu in its top corner moves
  it to another column, or to the top or bottom of its own when Position is
  mapped. Selecting a card moves no other, and the menu covers no title,
  whether the cards have colours or not, nor the middle of the card's top, so
  the card can be picked up from there. It needs no dragging, so it works
  with a finger on any browser, Firefox on Android included. A read-only
  document has no such menu.
- **AC-16** Given a move, the card shows in its new place at once. If Grist
  refuses the change, the card goes back where it was, the keyboard with it,
  and the widget says the change could not be saved, never that it was made,
  under the board and until another card is chosen.
  If a formula of the document puts the status back, the card goes back too.
- **AC-17** Given columns mapped to Fields, each card shows their values
  under its notes, in the order mapped, each as Grist's grid shows it: a
  Choice or a Choice List as chips in the choices' colours, a Reference by
  the text it shows, a Toggle as a box ticked or not, a date and a number in
  their column's format (separators, a percentage, a currency, decimals, a
  negative in parentheses), a hidden cell as `CENSORED`. Each value is named
  by its column for a screen reader. An empty value takes no room.
- **AC-18** Given a mapped Due, each card shows its due date in its column's
  format; a date and time, there and among the card's fields, reads on its
  column's time zone, as in Grist. A card due before today, on the
  document's clock as in its formulas, is marked "Overdue", unless it is in
  the board's last column, where finished work goes.
- **AC-19** Given a Choice Status whose choices have colours, each card has
  a colour bar at its top, in its status's colour. Given a mapped Color, a
  Choice column, the bar takes that column's choice colour instead.
  (no test: colours; proof: the real-Grist check's screenshots, the
  demo's Color mapped to Priority)
- **AC-20** Given a card, Enter, a double click or its "Open" button opens a
  side panel with every column of its row the settings don't hide (AC-35),
  in the Record editor's form, proved there: each edited by its type, a
  formula shown and not edited, a cell the access rules hide said to be
  hidden and never written (its AC-16), an Attachments column as its files
  (AC-15), required and read-only fields (AC-17), and the choice between two
  values when a colleague changed the same cell (AC-18). Save writes the
  cells changed, and only them. Escape or Cancel closes it without writing.
  It stays on its card, under the title it opened with, when another row is
  selected in Grist, or none; once the card is deleted, or hidden from the
  person, it says so. A column renamed in Grist meanwhile keeps its field.
- **AC-21** Given a column, "Add a card" at its foot takes a title and adds
  a row with that title and the column's status, at the column's end when
  Position is mapped. The new card is selected, and the box stays open for
  the next one. Escape closes it, and the
  keyboard is back on its button. A card that the section doesn't show, since
  it shows those of a client selected beside it, or of a filter, is said to be
  added, with a button that opens it: Grist fills in the client in its own
  views only, and doesn't tell a widget which one is selected.
- **AC-22** Given an open card, "Delete" asks first; once confirmed, the
  card's row is removed from the table, and the page says so, to a screen
  reader too, and that Grist's Undo brings it back.
- **AC-23** Given a document open read-only, the panel shows the row's
  fields without letting them change, and there is no "Add a card", "Add
  column" or "Delete".
- **AC-24** Given a search, the shared frame's, the board shows only the
  cards whose row holds the text in any column the board maps (title, notes,
  status, fields, due date, lane), whatever its case and accents, and the
  header says how many of how many it shows, with a button that shows them
  all again.
- **AC-25** Given a Choice, a Choice List, a Reference or a Reference List
  among the columns the board maps (Status, Fields, Color, Lane), "Filter by" offers it, and its values show
  as buttons: the board shows the cards with any of the values pressed. Past
  eight values, a list to search takes several instead, the first fifty that
  match at a time, and "(empty)" is offered when a card has no value. A date
  among them, the due date too, is filtered by a period (before today, today,
  this week, this month, after today) or from a day to a day, either left open; a card
  without that date is left out. Several filters apply together, each removed
  alone, with the search, on top of the section's own filters.
- **AC-26** Given a search or a filter, the same person finds it again when
  the widget next opens in their browser, where it has a storage for the
  widget: none once the widget is saved in the document. It is never saved in
  the widget's options, so no one else's board changes.
- **AC-27** Given a board, Tab stops once in each column's cards: one card
  per column takes the focus, the selected one when it is there. The up and
  down arrow keys go from card to card, left and right to the nearest card
  in the next column with cards, Home and End to the column's first and
  last.
- **AC-28** Given a focused card, Space picks it up and a screen reader is
  told how to move it. The arrow keys then move it, each move saved and
  told: left and right to the next column, up and down within its column
  when Position is mapped. Space or Enter drops it there; Escape puts it
  back where it was picked up, its lane left as it is. Once someone else has
  moved it to another column, it is no longer picked up.
- **AC-29** Given a column, its collapse button narrows it to its name and
  count, and the button opens it again. This is for that person: kept in
  their browser, where it has a storage for the widget, and in no option.
  The widget's settings say which columns are collapsed when the board
  opens, for everyone; when that changes, each board follows it.
- **AC-30** Given a limit set for a column in the widget's settings, its
  count shows as "n / limit", flagged once there are more cards than the
  limit. A move into it is never blocked. Given a search or a filter that
  leaves some of a column's or a lane's cards out, its count says how many it
  shows before all it holds: "1 of 6", or "1 of 6 / 8" with a limit.
- **AC-31** Given a mapped Lane, the cards are grouped in rows across the
  columns, one row per lane: a Choice column's choices in their order, else
  the values in the order rows use them, "No lane" first when a row has
  none. Each column's name, count and limit show once, above the lanes.
  Until a row has a lane or the column has choices, the board shows no
  lanes.
- **AC-32** Given lanes, a card moves within its lane: dragged to another
  column of its lane, it gets that column's status; dropped on another lane,
  it stays where it is, and its "Move to…" menu offers no lane. Its lane is
  changed in its form. "Add a card" in a lane's column adds the row with both.
- **AC-33** Given columns hidden in the widget's settings, the board shows
  neither them nor their cards, and the header says how many cards it shows
  of how many. "Move to…" and the keyboard's moves skip them. The settings
  list every column with its limit, its colour, a switch and its place in
  the order; all are saved in the widget's options, the same for everyone.
- **AC-34** Given a Reference Status, the columns are the referenced
  table's rows, in its order, each named by the text the reference shows, or
  by its row's number when that is empty or hidden, or when it shows none, "No status" first when a
  card has none. A move writes the row's reference, or none in "No status". The
  columns take the theme's colours in turn, as a table has no colours. When
  that table can't be read, the board says so: its cards show, and none can
  be added or change column. Status renamed in Grist with the board open
  changes none of this.
- **AC-35** Given the card form's fields in the widget's settings, each with
  a switch and arrows to move it up or down, the panel shows the fields
  switched on, in that order: the saved order first, then the table's other
  columns in its order. Each can be set as required or read-only too, as in
  the Record editor (its AC-17). All of it is saved in the widget's options,
  the same for everyone. Every setting saves only what was
  changed, refuses what it doesn't take and says what it expects, and can be
  put back to its default. A number typed is saved as soon as its box or the
  widget is left.
- **AC-36** Given a Text column Grist shows as a link (its text, then its
  URL), or a text that is one http(s) URL, the card shows it as a link: a
  click opens it in a new tab, without the page reaching back to the
  widget. Only an http(s) URL is a link; anything else shows as text. The
  card stays one button with nothing focusable in it, so the keyboard
  opens the link from the panel, where each field holding one has an
  "Open the link".
- **AC-37** Given a card whose status or lane the access rules hide, or whose
  formula failed, its column or lane is named as Grist shows the cell
  (`CENSORED`, an error). No other card can be moved or added there, nor to
  a referenced row that is gone or hidden, and a hidden status is never
  written over: the widget says so, and the card stays where it was.
- **AC-38** Given a table whose columns aren't chosen yet, the widget proposes
  a title and a status, found by the columns' names and by what their cells
  hold: each in a list where another can be picked, above the board itself,
  drawn with them on the table's rows. Nothing moves in it, and nothing is
  written before "Use these columns", which keeps them in one change. When it
  recognises none, the lists are empty. A column chosen in Grist's panel always
  wins: from the first one, the widget asks for the others there, and the lists
  don't come back for one that is gone or hidden from the person. Someone who
  can only read is told that a person who can edit has to choose.
- **AC-39** Given a move of a card whose column
  someone else has just changed without the board showing it yet, or has
  changed while the mouse held it, nothing is written: the card shows where
  they put it, the keyboard with it and no longer picked up, and a line under
  the board says so, with "Keep mine". That makes the person's move over what
  the board now shows, and is refused the same way if it has changed again. It
  isn't offered once the card is gone. A change of the order alone is written
  over without a question; so is one that reaches Grist once the move has been
  checked, on its way there: Grist keeps the last to arrive.
- **AC-40** Given the board, the camera button opens a dialog with a 16:9
  page of it for one slide, shown to scale as it will be saved; the title,
  the line beside it and whether the day shows can be changed there and show
  at once, then the page is downloaded as an image (PNG) or copied. It holds the board's title and its count
  of cards, then the
  open columns of the person's view side by side, each with its colour, its
  count and its first cards. It is the board as it is then: the cards the
  search and the filters let through, the columns of "One column per", and
  with lanes a row of the columns for each of the first 3 lanes, then how
  many lanes are left out. A card there is the board's
  own card, with its notes, its fields and its due date: what a card shows
  on the board, it shows on the slide; the dialog has a switch for each of
  them (the notes, each field, the due date), which takes it off the slide
  and leaves the board as it is. With a Color column, a legend under them names each colour
  of those columns' cards, unless the dialog's switch takes it off. A slide
  holds every open column in its width, the board drawn smaller when they
  are more than five, and in each the cards that fit whole: past them, it says
  how many more there are, never a second slide. When the image can't be made, the widget says so.
  The image itself is the browser's, and its proof the preview document.

- **AC-41** "New card", in the header, opens the row's form on a new row,
  which begins in the first open column, at its end when Position is mapped;
  saved, it is the selected card. Not in a read-only document.
  (no test: a button on the row's form; proof: the real-Grist check)
- **AC-42** Given the board, two menus stand above it after one word, "Group
  by", as on the Gantt chart: the lanes' (AC-43), then, after a stroke, the
  columns'. That second menu, "One column per" to a screen reader, says which
  column of the table it has a column for: the one saved in the settings, or
  the mapped Status; a person may pick another for themselves, kept in their
  browser and saved nowhere. It offers the Choice, Reference and Text columns
  that no formula fills. A move, and "Add a card", write the column picked,
  whether the widget maps it or not. The columns' order, colours, limits and
  hidden ones, set by name in the settings, apply to the columns that bear
  those names.
- **AC-43** Given the board, the first menu, "Group by", says which column
  groups the cards in lanes: the one saved in the settings, or the mapped
  Lane, or none; a person may pick another for themselves, or "None". It
  never offers the column the board has its columns for. A card still moves
  within its group (AC-32).
- **AC-44** Given a Reference column, the board shows for each row it points
  to what the column shows in Grist. The widget's configuration has a line
  per Reference column of the table, "As in Grist" until another column of
  the referenced table is chosen there (option `refShows`, by column id):
  the board's columns, its lanes, the cards' fields and the form then show
  that one, in this widget alone, and a move still writes the row. The
  columns' own settings (order, limits, colours) go by their names: they
  start over when the names change.

## Standard criteria

The same in every catalog widget ([ADR 0018](../../docs/decisions/0018-standard-criteria.md)).

- **AC-volume** Given 5,000 rows, the widget renders them with at most 3,000 DOM nodes.
- **AC-keyboard** Tab reaches the widget's controls without getting stuck, and the page passes axe after it.
- **AC-narrow** The widget fits a 320 px side panel and a 1,280 px page, without scrolling sideways.
- **AC-readonly** On a document open read-only, the widget shows its data, and if it writes, it says why it can't.

## Out of scope

- Attachments on a card: they are in its panel. There, a Reference List
  column is shown, not edited: Grist's own record card does it.

## Demo data

A team's tasks: about ten rows across "To do", "Doing", "Review" and
"Done", some with notes, each with its Position in its column, an owner
(Choice), a priority (Choice, which colours the cards), a due date, some
past, an estimate in days, and for a few a link (a Text column with
Grist's HyperLink cell format: a label then an invented URL on
example.com, or the URL alone). The Status choices have their own colours.
