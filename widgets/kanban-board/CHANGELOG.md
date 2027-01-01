# Changelog

What changed in each version, for the people using the widget. Newest first.

## 0.20.0 (2027-01-01)

### Minor Changes

- c37d183: The board has two menus above it, as the Gantt chart: "One column per" picks the column whose values make the board's columns, and "Group by" the one that groups the cards in rows, or none. Each person's pick is their own, kept in their browser; the settings hold everyone's start, and the mapped Status and Lane columns stay the start of a board made before. Moving a card, or adding one, writes the column picked. In the shared frame, `add()` takes a value for a column the widget doesn't map, named by its own id.

### Patch Changes

- f9d9494: The widgets share one header. The chart has the same as the Gantt chart and the Kanban board: its title on the left, the Image button and the settings on the right, no longer over the chart's bottom right corner. The Gantt chart and the board have a button there that adds a row ("Add to" and the table's name on the Gantt chart, "New card" on the board): it opens the row's form on a new row, the card's in the first open column. A new widget's components hold `WidgetHeader` and `NewButton` in `components/grist/shell`, and `<WidgetFrame newRow="New order">` draws the button. Nothing to do in an existing widget.
- c4ac594: A choice added to a column in Grist, or a row added to the table a reference points to, shows as soon as the person comes back to the widget: on the Kanban board, the new column is there without a reload. A widget made with `create-grist-widget` gets it with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, and has nothing else to change.
- e8b5bfa: Filters on dates, and on what is empty. "Filter by" now offers the date columns: keep the rows before today, of today, of this week, of this month or after today, or from a day to a day, leaving either end open. A filter on a choice or a reference offers "(empty)" when a row has no value. A widget made with `create-grist-widget` gets both with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, and has nothing else to change.
- 8b85dff: The search and "Filter by" of the Gantt chart and of the Kanban board take every column of your table, not only those mapped to the widget: you can filter a chart by who a task is assigned to without mapping that column. In a widget made from the template that maps its columns, `<WidgetFrame>` does the same; an existing widget has nothing to do.
- 35e1476: A widget no longer shows an empty table for an instant when its page opens. A real Grist answers a widget before its table has loaded, with no row, then with the rows: `records` and `mappedRecords` now stay `null` through that first answer, for up to a second, so a widget shows its rows at once (a table that has none shows as empty a second later). The Kanban board and the Gantt chart show a skeleton meanwhile, and the chart draws nothing instead of "Nothing to chart yet". A test of an empty table has to wait for that second: `findByText(…, {}, { timeout: 3000 })`, Testing Library's default being one.
- 4243a39: The Gantt chart and the Kanban board word their two menus the same way: "Group by", then the two choices after it, separated by a stroke (the sections then the rows on the chart, the lanes then the columns on the board). On the Gantt chart, the header's first button closes the list of rows, leaving the groups' names on the timeline, and a bar under the mouse shows that it opens. In a widget made from the template, `<ColumnPicks>` groups such menus, `<Lead>` puts a button before the header's title and `SideButton` is that button; an existing widget has nothing to do.
- d3e1f96: The board's header is the one every widget has: the same height and title size as the Gantt chart's and the chart's, and in a narrow section the count of cards takes the title's place.
- c19230f: The Kanban board keeps the columns of a Status column that a formula fills: the "One column per" menu always offers the mapped Status, so a board made before the menu opens as it did. In a widget made from the template, `useColumnPick` always offers the column its setting's `mapped` names.
- 052aa71: The Kanban board's search and filters are the shared frame's, as on the Gantt chart. The search also looks in the status and the lane; "Filter by" also offers them. The header says "3 of 12" in place of "3 of 12 cards shown". A search or a filter kept in a browser before this version is asked once more; the folded columns stay.
- 4cde94f: The Kanban board opens a card, and adds one from "New card", in the shared frame's form. After a card is deleted, the page says so at its foot, and that Grist's Undo brings it back. For a widget made with `create-grist-widget`: the heart's `open()` also takes `{ id, name }`, a row that the section doesn't show (its link or its filter leaves it out), to open it in the form.
- aef3dc8: The board no longer has an "Add column" button after its last column. A column is added where the statuses are kept: a choice of the Status column, or a row of the table it refers to, in Grist. The columns added with the button before stay shown.
- 4d4e9fe: On a board with lanes, a card moves within its lane: dragging it, or its "Move to…" menu, changes its column, never its lane. To change a card's lane, open it and change the field in its form.
- 95cc51c: The Kanban board shows its header (its title and the settings' button) while it loads, over the skeleton, as the widgets made from the template do. A new widget's `AGENTS.md` says how a widget waits: its header, then `<WidgetSkeleton />`, and its content drawn once. `WidgetSkeleton` no longer takes `bar`. Nothing to do in an existing widget.
- 5ff4b0a: A Reference List column is edited in a row's form, on the Kanban board, the Gantt chart and the Record editor: each row it points to is named as the column shows it, with a button that takes it out, and a list of the table's other rows adds one. Until now it was shown as text. In a Choice List field, a chosen choice is filled and ticked, so it no longer looks like the others. Nothing to do in a document. A widget made with `create-grist-widget` gets it with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`; one that gives `FieldControl` its `labels` may add `add` and `remove` to name the list and its buttons.
- ec2962c: A reference shows what its column shows in Grist, written as that column writes it: a group named by a referenced date or amount reads as in the grid. The Gantt chart's and the Kanban board's settings have a new section, "References", with a line per Reference column: "As in Grist" until another column of the referenced table is chosen, for this widget alone. On a Kanban board whose columns come from a Reference column that shows a date or a number, the columns take the names Grist writes: an order, a colour, a limit or a hidden column set by the old name in the settings is set again. A new widget has the section from the template. Existing widgets can take it with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, then `refs: shownRefs()` in their `defineSettings()`; nothing else changes.
- 7325c49: Several filters at once, on more columns. "Filter by" now adds a filter each time, and each is removed with its cross; a card or a task is kept when it has one of the values pressed in every filter. Reference and Reference List columns can be filtered too, by the name of the rows they point at. A column with more than eight values opens a list to search, where several values are kept. On the Gantt chart, a filter you had before is still there. A widget made with `create-grist-widget` gets this with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`; its own code changes only if it read `find.filter`, now the list `find.filters`.
- 7e73439: The Kanban board's image for a slide now follows the board's lanes ("Group by"): a row of the columns for each lane, as on the board, instead of all the lanes as one.
- b7e1e5b: The Kanban board's image dialog now has a switch for each thing a card says besides its title (its notes, each of its fields, its due date): switched off, it leaves the slide, and the board stays as it is.
- 7e57cdd: The "Image" button of the Kanban board, the Gantt chart and the Chart builder is now a camera icon that opens a dialog: it shows the slide's image as it will be saved, lets you change its title, the line beside it and whether the date shows, then download it or copy it. The Gantt chart's dialog also chooses where the tasks' names go (beside the rows, after the bars or in the bars) and whether each bar shows its first and last day. A new widget's `SlideButton` (`components/grist/slide`) does the same; a widget made earlier gets it with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, and has nothing else to do.
- 6fd74e7: The Kanban board, the Gantt chart and the Chart builder have an "Image" button: it makes what the widget shows into a 16:9 image (PNG) for one slide, with a title and the day, to download or to copy and paste in a presentation. The board gives its open columns with their counts and cards, the Gantt its tasks' days, the chart its series and legend; what one slide can't hold is counted ("+ 12 more"), never cut. A new widget's components hold `SlideButton` and `SlideMore` in `components/grist/slide`; a widget made earlier gets them with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, and has nothing else to do.
- d831089: The image dialog of the Kanban board, the Gantt chart and the Chart builder now shows the slide itself, to scale: a change of its title or of a setting shows at once, and the image is made only when you download or copy it. A new switch adds a legend of the colours: the statuses of the Gantt chart's bars, and the Color choices of the Kanban board's cards. A new widget's `SlideButton` (`components/grist/slide`) does the same, with `SlideLegend` for the legend; a widget made earlier gets them with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, and has nothing else to do.
- 16458b4: The Kanban board's image for a slide now draws the board's own cards, with their notes, fields and due date: what a card shows on the board, it shows on the slide. Each column holds the cards that fit whole, and a switch of the dialog keeps the titles only. A new widget's `SlideFit` (`components/grist/slide`) does this for any list of a widget's own components; a widget made earlier gets it with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, and has nothing else to do.
- b465675: The image for a slide now shows everything in the slide's width, drawn smaller when it takes it. The Gantt chart's covers all the days of its tasks, not only those in view, and holds more rows. The Kanban board's holds every open column. A new widget's `SlideScale` (`components/grist/slide`) does it for any content; a widget made earlier gets it with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, and has nothing else to do.
- 5b1ade8: A widget waits with a skeleton, the grey shapes of what comes, instead of "Loading…" or a first draft of its content. The Kanban board no longer draws its cards twice when its page opens: once from the rows alone (columns in the rows' order, default colours, raw dates), then with the table's columns read; it now waits for them. `<WidgetSkeleton shape="rows" | "board" | "chart" />` is in `components/grist/shell`, and the frame (`components/grist/frame`) uses it. A widget made earlier gets it with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`.

## 0.19.1 (2026-12-28)

No changes in this release.

## 0.19.0 (2026-12-28)

### Patch Changes

- 7ef54d0: An attached picture the browser can't draw (a TIFF, a damaged file) shows as a file with its type, not as a broken image.
- 14743a1: Status renamed in Grist while the board is open no longer hides the board's empty columns, nor stops its cards from moving when it is a Reference.
- 5e859d0: A column renamed in Grist, or given another type, while a widget is open is followed at once: its field in a form no longer turns empty, and the first screen no longer refuses it.
- 8636913: A document set to US dollars in another country's language, French for example, shows its amounts in dollars, as Grist does. A widget wrote them in euros, and a form refused "5 $".
- bbb386a: A card moved just after someone else moved it, before your board shows it, no longer undoes their move without a word: the card shows where they put it, a line under the board says so, and **Keep mine** makes your move all the same. On a slow connection, a card moved several columns with quick key presses stops where you leave it, not a column short.
- f428cc9: A card that someone else moves while you hold it with the mouse no longer undoes their move without a word when you let go: it shows where they put it, with **Keep mine**. Picked up with the keyboard, it is no longer picked up once they have moved it.
- 96be353: A chosen card can be picked up again by the middle of its top: its actions, "Move to…" now an icon that opens the same list, take the corner only. With a search or a filter on, a column and a lane say how many cards they show of how many they hold: "1 of 6".
- 7ef54d0: In a narrow section, the panel that opens a row takes the whole width.
- bb758fb: A widget that has just been saved in the document says so once, for 8 seconds. It said so at every opening for a minute, on each of its copies, and until a click: the notice hid the bottom of the widget, a chart's legend for example.

## 0.18.0 (2026-12-27)

### Patch Changes

- d75f818: The "‹ ›" buttons in the columns' headers are gone. The order of the columns is set in the settings (the gear), with the arrows of "Order"; then click Save at the top of the section. An order already saved doesn't change. Folding a column no longer folds it for everyone: "Collapsed", in the settings, says which columns are folded when the board opens.
- d75f818: A card whose status is hidden from you by the access rules, or in error, has a column named as Grist shows that cell (`CENSORED`, `#ValueError`), and stays in it. It sat under "No status", and moving it wrote over the status that you couldn't see.
- d75f818: A board grouped by a reference that shows no column names its columns `#1`, `#2`, where it named them `1`, `2`. The order, the limits, the colours and the hidden columns of such a board were saved under the old names: set them again in the settings.
- d75f818: A board that you add proposes its columns. It finds a title and a status in your table, and shows the board they make, with your own rows. If one is wrong, pick another in its list: the board follows. "Use these columns" keeps them, in one change that one Undo takes back, and nothing is written before it. A board that already has its columns doesn't change.
- d75f818: From Grist 1.7.22 on, the board saves itself in your document as it keeps its columns, in the same change, and says so. It then works without our site, and keeps its version until someone installs a newer one; a dot on its gear says when one changes something in it. Its settings return it to its address. Once saved, it opens each time without your search, your filter and the columns you collapsed, which Grist gives it no place to remember; its settings still say which are collapsed for everyone. A board installed before stays at its address until you click "Save in the document" in its settings. [More](https://gristwidgets.com/docs/use#saved-in-your-document).
- d75f818: On a page that shows one client's cards, "Add a card" says that the card is added but isn't among those shown, with a button that opens it to choose its client. The board said nothing, and the card was easily added twice.
- d75f818: A date on a card is written as its column shows it in the table, no longer in your language's own way, and files as "2 files". An amount has the document's currency when its column names none. "Overdue" follows the date in the document's time zone, no longer your computer's.
- d75f818: Choosing a card moves no other: "Move to…" and "Open" are on its top edge. Its panel stays on that card, with what you typed, when another row is selected on the page, and the files in it are large enough to recognise. When Grist refuses a move, the reason stays under the columns until you choose another card.
- d75f818: When a colleague changed a field that you are changing too, Save no longer writes over theirs: the form shows the two values, and you choose. A field that you didn't touch takes theirs.
- d75f818: A number is read as Grist's own cell reads it, in the document's language: in an English document, `1,234` is 1234. It was saved as 1.234: numbers typed so in the widget are worth checking.
- 2d069f7: A text of several lines keeps its line breaks when you change it in the form, even if its column doesn't wrap its text.
- 0f4ac2a: The widget takes your Grist's colours, font and corners, and your organisation's style (from Grist 1.7.22), with no white page first. With a mouse, it is as compact as Grist's panels. A document can have its own theme for this site's widgets: paste it under "Theme", in the Kanban board's settings for example.
- d75f818: In the settings, a field of the form can be "Required" or "Read-only". The form now also shows the columns that Grist fills in by itself, such as "Created by" and "Created at": hide them there if you don't want them.
- d75f818: The widget's settings open from its gear too. Each can go back to its default, says why it refuses a value, and keeps what you type when you click elsewhere. They end with "Report a problem".
- d75f818: When Grist refuses a change, the reason is in your language: a read-only document, a hidden cell, a cell changed meanwhile, a row that is gone. It no longer pushes the widget's bottom out of view.
- d75f818: In a document with access rules, everyone who can open a file sees its name: only an owner did, the others read `#7`. Everyone sees the table's columns in the same order, unless the settings give another. In a list of rows to choose from, a row whose name is hidden from you is shown by its number, `#2`.
- 2d069f7: A very long text in a link or an e-mail address no longer freezes the widget.
- d75f818: Once the widget has full access, its page can reach only your document's Grist server and the site it comes from. It could reach any server until now, and still can on a Grist whose API and pages have two addresses.
- d75f818: About 198 KB to download when the widget opens, from 159 in 0.17.0; most of it is shared with the other widgets, and downloaded once.

## 0.17.0 (2026-12-25)

- In a card's panel, an Attachments column is a files field: the row's files with their names, an image as its thumbnail; a file opens large (an image or a PDF, each with its download, another type as a link to download), the next and the previous a key away; files are added by a button, a drop or a paste, and removed by their button. The cell changes on Save, with the other fields. A document open read-only shows the files, with nothing to add or remove.
- To read and add those files, the widget now calls the document's own Grist server, with the short-lived access token Grist gives a widget with full access, which it already asked for. These are its only network calls. Its Content Security Policy now allows calls to web servers, because no build can know your Grist's address; the widget calls only your Grist.
- A cell the document's access rules hide from you reads `CENSORED` in the panel, as in Grist; it can't be edited and Save never writes it.
- On a card, a number reads as its column's format in Grist gives it: separators, a percentage, a currency the column names, its decimals, a negative in parentheses. A currency the column leaves to the document is written without its symbol.
- A date and time, among a card's fields and as its due date, reads on its column's time zone, as Grist shows it. It read on your computer's.
- About 12 KB more to download when the widget opens (159 KB): the files field and the window a file opens in.

## 0.16.7 (2026-12-23)

- Faster on a large table: with 5,000 cards, a change in the document held the board for 0.2 seconds; it takes under 0.1.
- On a card, a formula that gives a record reads as in Grist (`People[2]`) instead of as code.
- An older version's own address now opens the newest one, at `v0`: the site no longer serves the versions it replaced, nor their faults. A document set to `v0` or `latest` sees no difference. To stay on one version, host a copy: https://gristwidgets.com/docs/use/organisations/.

## 0.16.6 (2026-12-23)

- About 113 KB less to download when the widget opens: the copy of Grist's own code it ships is lighter. Nothing changes in how it works.

## 0.16.5 (2026-12-22)

- In a card's panel, a field that can't be edited (a formula, a list of references, attachments) reads as its column shows it: a date as your language writes it (a date and time on the column's clock), a reference as the row it points to, an attachment as its file's name. Before, it showed what Grist stores: a number for a date, a row number for a reference.
- A cell left as it was never blocks Save: text in a number column ("n/a") no longer keeps the other fields of its row from being saved.
- Text in a date and time column ("soon") no longer stops the widget when a card's panel opens on its row.
- If Grist refuses to give the table's columns again, a card's panel keeps the fields it had.

## 0.16.4 (2026-12-22)

- Nothing changes in how it works. The code that writes a cell as text (a number or a date as your language writes them) now comes from the SDK the widget is built with.

## 0.16.3 (2026-12-22)

- While searching or filtering, "35 of 1,200 cards shown" writes its count the way your language writes numbers, as it already did with every card shown.

## 0.16.2 (2026-12-22)

- The demo shows links with a label: its Link column has Grist's HyperLink cell format, so a cell written as a label then its address ("Venue https://example.com/venue") shows "Venue" as the link on the card. Nothing changes in the widget itself.

## 0.16.1 (2026-12-22)

- A count of one reads "1 card", "1 more column" and "1 more lane", not "1 cards". In French, zero takes the singular too ("0 carte"). When every card is shown, their count is written the way your language writes numbers ("1,000 cards").

## 0.16.0 (2026-12-16)

- Choose the card form's fields in the widget's settings: a new "Card form" section hides a field or moves it up or down. The card's panel then shows its row's fields in that order, without the hidden ones. Saved for everyone.
- Links open in a new tab. A Text column with the HyperLink cell format, or a text that is a single web address (http or https), shows as a link on the cards, and the card's panel has an "Open the link" button next to the field.
- The messages around the board (alerts, the column mapping's notices, the settings' "Back to widget") are in French too when your browser prefers French.
- Updated libraries (icons, styles, the virtual scrolling of long columns, the build): no change in how it works.

## 0.15.1 (2026-12-11)

- Updated libraries (icons, styles, the build): no change in how it works.

## 0.15.0 (2026-12-03)

- Status can be a Reference column: the referenced table's rows are the columns, in its order, named as the reference shows them. Moving a card writes its new row, and "Add column" adds a row to that table. A table has no colours, so the columns take the theme's in turn (Auto), which the settings can change.

## 0.14.0 (2026-12-03)

- Coloured columns. Each column is tinted with its status's colour in Grist, with a dot by its name; a status without colour is grey. When no status has a colour (a Text or Reference status, or choices left uncoloured), the columns take six colours of the theme in turn. Tints stay faint in Grist's dark theme.
- Choose a column's colour in the widget's settings: Auto (the default, as above), one of the six colours, or none. Saved for everyone.
- A gear in the header opens the settings: columns shown, colours and limits.
- Cards are white on their column's tint, with a soft shadow that lifts on hover, and a short colour bar at their top (their status's or their Color's) instead of the side stripe. The due date is a small chip with a calendar. The selected card has a lighter ring.

## 0.13.0 (2026-12-03)

- A new look. The board sits on a light background, under a header that holds the title, the card count, the search, "Filter by" and "Add column", which now opens its box on demand. A filter has its own bar: the field's name, its values to press, and "Show all cards".
- Columns have a header of their own. Their moves (‹ ›) show when the pointer or the keyboard is on the column, and always on a touch screen. Icons replace the text arrows.
- Cards are clearer. Each value has its column's name ("Days 2"), choices are badges in their colours, and the due date has a calendar icon and its month in words, in red once overdue. An empty column shows a dashed "No cards".
- The card's panel slides in from the side. Its buttons have icons, and Escape, the × or a click beside it closes it.

## 0.12.0 (2026-12-01)

- Hide columns from the board in the widget's settings (Open configuration): each column has a switch. A hidden column and its cards disappear for everyone, the header says how many cards the board shows of how many, and "Move to…" and the keyboard step over it. The settings list each column on one line, with its switch and its limit of cards.

## 0.11.0 (2026-12-01)

- A long column scrolls through all its cards: no more "Show more" past 50. Only the cards in view are drawn, so a board of thousands of rows stays fast. The card selected in Grist, and the card the keyboard is on, are always there: Tab, the arrow keys, Home and End reach any card.

## 0.10.0 (2026-12-01)

- Swimlanes: map a Lane column (a Choice or a Text column: a team, a client, a priority) and the cards are grouped in rows across the columns, one row per lane, in the choices' order. Each column's name, count and limit show once, above the lanes.
- Drag a card to another lane's column, or choose the lane in its "Move to…" menu: it gets that lane and that column's status. "Add a card" in a lane's column adds the row with both.
- A Lane column no row uses yet, without choices, makes no lanes: the board stays as it was. The board shows the first 20 lanes and says how many more there are.

## 0.9.0 (2026-12-01)

- The keyboard goes through the board faster: Tab stops once in each column, on its selected or last focused card. The arrow keys go from card to card and from column to column; Home and End go to a column's first and last card.
- Moving a card from the keyboard: press Space to pick it up, the arrow keys to move it (each move saved), and Space or Enter to drop it. Escape puts it back where it was. Alt with an arrow key still moves a card at once. **The arrow keys alone no longer move a card**: they move the focus.
- Collapse a column to its name and count with the button before its name. The board remembers it for everyone, in the widget's options.
- A limit of cards per column (work in progress), set in the widget's settings ("Open configuration"). The column's count shows as "n / limit", flagged once it holds more. A move is never blocked.

## 0.8.0 (2026-12-01)

- Search the cards: the board shows only those whose title, notes, fields or due date hold the text, whatever its case and accents.
- Filter by a Choice or Choice List among the fields on the cards, or the Color column: press its values to show the cards with any of them. Past eight values, a list takes one value instead.
- The board says how many cards it shows of how many, with a button that shows them all again. A search and a filter add to the section's own filters.
- Your search and filter come back when you reopen the board in the same browser. They are yours alone: they're never saved in the widget's options, so no one else's board changes.

## 0.7.0 (2026-12-01)

- Open a card to see and edit its whole row: press Enter on it, double-click it, or use the Open button under the selected card. A side panel shows every column of the row, each edited by its type, as in the Record editor; a formula column is shown, not edited. Save writes only what you changed; Escape or Cancel closes without writing.
- "Add a card" at the foot of each column adds a row with that column's status, at the column's end when Position is mapped. The new card is selected, and the box stays open for the next one.
- Delete a card from its panel: the widget asks first, then removes its row from the table.
- On a document open read-only, the panel shows the row without letting it change, and there is no "Add a card" or "Delete".

## 0.6.0 (2026-12-01)

- Cards can show more of the row: map columns to Fields and each card shows their values under its notes, each by its type. Choices show in their colours, references by their shown text, toggles as a ticked or empty box, dates and numbers as your language writes them. An empty value takes no room.
- Map a Due date and each card shows it, marked "Overdue" once it has passed, unless the card is in the board's last column.
- Each card has a coloured stripe: its status's colour, or, when you map a Color column (a Choice column, a priority for instance), that choice's colour.

## 0.5.0 (2026-12-01)

- Cards keep an order within their column when you map a Position column (a number). Drop a card above or below another and it goes exactly there, shown by a line while you drag. Its new Position falls between its neighbours', so no other row changes.
- Alt with the up or down arrow moves a card within its column from the keyboard.
- The selected card has a "Move to…" menu: another column, or the top or bottom of its own. It works with a finger on every browser, including those where dragging doesn't.
- A moved card shows in its new place at once. If Grist refuses the change, it goes back and the widget says why.
- Dragging now starts on Chrome for Android.

## 0.4.0 (2026-12-01)

- When Status is a Choice column, its choices are the board's columns, in the order and colours set in Grist. A choice no card uses yet has its column too, so you can drop a card into it.
- A status that isn't one of the choices gets its own column, marked "Not a choice". Cards without a status get a "No status" column.
- "Add column" on a Choice column adds the choice to the column in Grist, so the cards moved there hold a valid value.
- The widget warns when two of its fields are mapped to the same column. Grist would silently drop the changes to that column.

## 0.3.4 (2026-11-28)

- Built with the latest version of grist-widget-sdk: nothing changes on screen.

## 0.3.3 (2026-11-21)

- No more linking alert ("Widget linking") in a section that follows no other, or that no section follows: the widget works either way.

## 0.3.2 (2026-11-21)

- The widget loads again: Grist started serving its plugin script as a development build that this widget's security policy refuses, which left every copy on "The Grist plugin did not load". The widget now ships its own copy of Grist's plugin script, a fixed version without that problem, and runs no script from anywhere else.

## 0.3.1 (2026-11-16)

- Moving a card with the arrow keys keeps the keyboard on it in its new column, and a screen reader says where it went: before, the focus jumped back to the top of the board.
- A screen reader reads a card's notes along with its title and column.

## 0.3.0 (2026-11-16)

- "Report a problem": when a change fails to save, or if the widget ever stops working, a link opens this widget's bug form, filled in with its name and version. Nothing is sent from your document: you write what you choose.
- If the widget stops working, it says so, with a button to reload it, instead of showing an empty panel.

## 0.2.0 (2026-11-16)

- A column of many cards shows them 50 at a time, with a button for the next ones (the card selected in Grist is always shown): the board stays quick with thousands of rows.

## 0.1.1 (2026-11-15)

- The widget's page carries a Content Security Policy: only its own code and Grist's plugin API run in it, which keeps a document's content from running anything there.
- Its options now carry their version, so a later version can change how it keeps them without losing yours.

## 0.1.0 (2026-11-14)

First release. Move cards between status columns by dragging, or with the arrow keys.
