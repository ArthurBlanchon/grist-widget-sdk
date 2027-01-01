# Changelog

What changed in each version, for the people using the widget. Newest first.

## 0.20.0 (2027-01-01)

### Patch Changes

- f9d9494: The widgets share one header. The chart has the same as the Gantt chart and the Kanban board: its title on the left, the Image button and the settings on the right, no longer over the chart's bottom right corner. The Gantt chart and the board have a button there that adds a row ("Add to" and the table's name on the Gantt chart, "New card" on the board): it opens the row's form on a new row, the card's in the first open column. A new widget's components hold `WidgetHeader` and `NewButton` in `components/grist/shell`, and `<WidgetFrame newRow="New order">` draws the button. Nothing to do in an existing widget.
- e8b5bfa: Filters on dates, and on what is empty. "Filter by" now offers the date columns: keep the rows before today, of today, of this week, of this month or after today, or from a day to a day, leaving either end open. A filter on a choice or a reference offers "(empty)" when a row has no value. A widget made with `create-grist-widget` gets both with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, and has nothing else to change.
- 8b85dff: The search and "Filter by" of the Gantt chart and of the Kanban board take every column of your table, not only those mapped to the widget: you can filter a chart by who a task is assigned to without mapping that column. In a widget made from the template that maps its columns, `<WidgetFrame>` does the same; an existing widget has nothing to do.
- 35e1476: A widget no longer shows an empty table for an instant when its page opens. A real Grist answers a widget before its table has loaded, with no row, then with the rows: `records` and `mappedRecords` now stay `null` through that first answer, for up to a second, so a widget shows its rows at once (a table that has none shows as empty a second later). The Kanban board and the Gantt chart show a skeleton meanwhile, and the chart draws nothing instead of "Nothing to chart yet". A test of an empty table has to wait for that second: `findByText(…, {}, { timeout: 3000 })`, Testing Library's default being one.
- dc2ce8d: The search and the filters are the page's own. A widget made with `create-grist-widget` has them in its header without a line in its heart, which is given `rows` (what they let through), `all` and `filtering`; the header says "3 of 12", and an empty page "Nothing matches". The template's list adds a row with the header's "New row" button. An existing widget that takes the components again (`pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`) and already calls `useRowFind` in its heart removes that call, its `<SearchAndFilter>` and its `<FilterBar>`, or passes `find={false}` to `<WidgetFrame>` to keep its own. The Gantt chart behaves as before.
- ba69dbe: The Gantt chart can write each bar's start and end dates: under its name, in the bar, or after the bar, as its configuration says ("Start and end dates on the bars"). The image's dialog starts on the same choice. "Today" is now in the header, right after the title. In a widget made from the template, `<Beside>` (`@/components/grist/frame`) puts a button of the heart's there; an existing widget has nothing to do.
- 59ef9e4: The Gantt chart has two menus over the rows' names: "Group by" chooses the column that makes its sections, and "One row per" the column whose values share a row (a person, a team), among the table's Text, Choice and Reference columns, mapped to the widget or not. A choice is your own, kept in your browser; the widget's configuration sets what everyone starts on, and a chart that maps Group and Sequence columns starts on them as before. In a widget made from the template, `column()` is a new kind of setting, and `useColumnPick` and `<ColumnPick>` (`@/components/grist/column-pick`) make such a menu; an existing widget has nothing to do.
- 3459dbe: The Gantt chart has a search and a filter, as the Kanban board has: type a text to keep the tasks that hold it in any column, or choose a Choice column under "Filter by" and press its values. They are your own, kept in your browser: nobody else's chart changes.
- 3f62dc7: The Gantt chart's header is your table's name after the number of its rows on the chart ("20 Works"), in place of "Gantt chart", and the widget no longer calls your rows "tasks": the header's button is "Add to Works", and the form and the messages say "row". In a widget made from the template, `<WidgetFrame>` without a `title` shows the table's name the same way, `newRow` alone words its button "Add to <table>" (`newRow="New order"` still gives your words), and the heart is given `tableName`. An existing widget has nothing to do.
- 4243a39: The Gantt chart and the Kanban board word their two menus the same way: "Group by", then the two choices after it, separated by a stroke (the sections then the rows on the chart, the lanes then the columns on the board). On the Gantt chart, the header's first button closes the list of rows, leaving the groups' names on the timeline, and a bar under the mouse shows that it opens. In a widget made from the template, `<ColumnPicks>` groups such menus, `<Lead>` puts a button before the header's title and `SideButton` is that button; an existing widget has nothing to do.
- 5ff4b0a: A Reference List column is edited in a row's form, on the Kanban board, the Gantt chart and the Record editor: each row it points to is named as the column shows it, with a button that takes it out, and a list of the table's other rows adds one. Until now it was shown as text. In a Choice List field, a chosen choice is filled and ticked, so it no longer looks like the others. Nothing to do in a document. A widget made with `create-grist-widget` gets it with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`; one that gives `FieldControl` its `labels` may add `add` and `remove` to name the list and its buttons.
- ec2962c: A reference shows what its column shows in Grist, written as that column writes it: a group named by a referenced date or amount reads as in the grid. The Gantt chart's and the Kanban board's settings have a new section, "References", with a line per Reference column: "As in Grist" until another column of the referenced table is chosen, for this widget alone. On a Kanban board whose columns come from a Reference column that shows a date or a number, the columns take the names Grist writes: an order, a colour, a limit or a hidden column set by the old name in the settings is set again. A new widget has the section from the template. Existing widgets can take it with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, then `refs: shownRefs()` in their `defineSettings()`; nothing else changes.
- 7325c49: Several filters at once, on more columns. "Filter by" now adds a filter each time, and each is removed with its cross; a card or a task is kept when it has one of the values pressed in every filter. Reference and Reference List columns can be filtered too, by the name of the rows they point at. A column with more than eight values opens a list to search, where several values are kept. On the Gantt chart, a filter you had before is still there. A widget made with `create-grist-widget` gets this with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`; its own code changes only if it read `find.filter`, now the list `find.filters`.
- 7e57cdd: The "Image" button of the Kanban board, the Gantt chart and the Chart builder is now a camera icon that opens a dialog: it shows the slide's image as it will be saved, lets you change its title, the line beside it and whether the date shows, then download it or copy it. The Gantt chart's dialog also chooses where the tasks' names go (beside the rows, after the bars or in the bars) and whether each bar shows its first and last day. A new widget's `SlideButton` (`components/grist/slide`) does the same; a widget made earlier gets it with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, and has nothing else to do.
- 6fd74e7: The Kanban board, the Gantt chart and the Chart builder have an "Image" button: it makes what the widget shows into a 16:9 image (PNG) for one slide, with a title and the day, to download or to copy and paste in a presentation. The board gives its open columns with their counts and cards, the Gantt its tasks' days, the chart its series and legend; what one slide can't hold is counted ("+ 12 more"), never cut. A new widget's components hold `SlideButton` and `SlideMore` in `components/grist/slide`; a widget made earlier gets them with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, and has nothing else to do.
- d831089: The image dialog of the Kanban board, the Gantt chart and the Chart builder now shows the slide itself, to scale: a change of its title or of a setting shows at once, and the image is made only when you download or copy it. A new switch adds a legend of the colours: the statuses of the Gantt chart's bars, and the Color choices of the Kanban board's cards. A new widget's `SlideButton` (`components/grist/slide`) does the same, with `SlideLegend` for the legend; a widget made earlier gets them with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, and has nothing else to do.
- 61e3e86: The Gantt chart's image for a slide now draws the chart's own calendar, fitted to the slide: the same header with its weeks or months, the same rows and the same bars. What the chart shows, the slide shows, and the dialog's choices (where the tasks' names go, each bar's dates, the legend) still apply.
- b465675: The image for a slide now shows everything in the slide's width, drawn smaller when it takes it. The Gantt chart's covers all the days of its tasks, not only those in view, and holds more rows. The Kanban board's holds every open column. A new widget's `SlideScale` (`components/grist/slide`) does it for any content; a widget made earlier gets it with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, and has nothing else to do.
- 5b1ade8: A widget waits with a skeleton, the grey shapes of what comes, instead of "Loading…" or a first draft of its content. The Kanban board no longer draws its cards twice when its page opens: once from the rows alone (columns in the rows' order, default colours, raw dates), then with the table's columns read; it now waits for them. `<WidgetSkeleton shape="rows" | "board" | "chart" />` is in `components/grist/shell`, and the frame (`components/grist/frame`) uses it. A widget made earlier gets it with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`.

## 0.19.1 (2026-12-28)

No changes in this release.

## 0.19.0 (2026-12-28)

### Patch Changes

- 7ef54d0: An attached picture the browser can't draw (a TIFF, a damaged file) shows as a file with its type, not as a broken image.
- 5e859d0: A column renamed in Grist, or given another type, while a widget is open is followed at once: its field in a form no longer turns empty, and the first screen no longer refuses it.
- 8636913: A document set to US dollars in another country's language, French for example, shows its amounts in dollars, as Grist does. A widget wrote them in euros, and a form refused "5 $".
- c070b67: A bar, or its end, let go quickly no longer shows dates that weren't saved: on a slow computer, the chart could show the new dates while the document kept others, without a word. What the bar shows once you let go is what is written; after Escape, it goes back.
- 4fe4078: A bar moved while someone else changes the same task no longer writes over dates you haven't seen: the chart says so and shows theirs, and **Keep mine** puts yours back in one click. After a task is deleted, a line at the foot of the chart says that Grist's Undo brings it back.
- 9323231: In a browser on WebKit, Safari's engine, a bar, or its start, dragged over the names no longer makes the chart scroll by itself, taking the bar weeks too far.
- 7ef54d0: In a narrow section, the panel that opens a row takes the whole width.
- bb758fb: A widget that has just been saved in the document says so once, for 8 seconds. It said so at every opening for a minute, on each of its copies, and until a click: the notice hid the bottom of the widget, a chart's legend for example.

## 0.18.0 (2026-12-27)

### Patch Changes

- d75f818: Moving a bar writes the dates it shows. In Weeks, the scale the chart opens on unless you chose another, a moved bar could write dates a week off, and a bar resized after its dates had changed elsewhere put the old ones back: check the tasks that were moved with the mouse before this version. A bar now follows its row when the dates change in the table, and goes back when Grist refuses its new dates.
- d75f818: A chart that you add proposes its columns. It finds a title, a start and an end in your table, and shows the chart they make, with your own rows. If one is wrong, pick another in its list: the chart follows. "Use these columns" keeps them, in one change that one Undo takes back, and nothing is written before it. A chart that already has its columns doesn't change.
- d75f818: From Grist 1.7.22 on, the chart saves itself in your document as it keeps its columns, in the same change, and says so. It then works without our site, and keeps its version until someone installs a newer one; a dot on its gear says when one changes something in it. Its settings return it to its address. A chart installed before stays at its address until you click "Save in the document" in its settings. [More](https://gristwidgets.com/docs/use#saved-in-your-document).
- d75f818: Every bar can be clicked and moved. On a line with several tasks, only the last one's could; a short bar couldn't, even alone. The panel that a click opens stays on its task, with what you typed, when another row is selected on the page, and the files in it are large enough to recognise.
- d75f818: The chart opens on today, or on the task nearest to it, where it could open on an empty stretch, and a "Today" button brings you back. In a narrow panel, the list takes a third of the width at most. Its dates and week numbers are in your language, and Tab stops once at each bar.
- d75f818: A task that ends before it starts is left out, and counted at the top with the others "without usable dates". It was drawn as a one-day task, and moving its bar replaced its real end.
- d75f818: A bar covers its last day on every scale, and a duration counts it: Monday to Friday is five days. Two tasks that share a day are no longer drawn one over the other.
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
- d75f818: About 206 KB to download when the widget opens, from 168 in 0.8.0; most of it is shared with the other widgets, and downloaded once.

## 0.8.0 (2026-12-25)

- In a task's panel, an Attachments column is a files field: the row's files with their names, an image as its thumbnail; a file opens large (an image or a PDF, each with its download, another type as a link to download), the next and the previous a key away; files are added by a button, a drop or a paste, and removed by their button. The cell changes on Save, with the other fields. A document open read-only shows the files, with nothing to add or remove.
- To read and add those files, the widget now calls the document's own Grist server, with the short-lived access token Grist gives a widget with full access, which it already asked for. These are its only network calls. Its Content Security Policy now allows calls to web servers, because no build can know your Grist's address; the widget calls only your Grist.
- A cell the document's access rules hide from you reads `CENSORED` in the panel, as in Grist; it can't be edited and Save never writes it.
- While a bar's end is dragged, the date shown follows your language's order: `4 déc. 2026` in French, where it read `déc. 04, 2026`.
- In the settings, the rows are a few pixels further apart.
- About 5 KB less to download when the widget opens (168 KB).

## 0.7.4 (2026-12-23)

- Faster on a large table: with 5,000 tasks, a change in the document held the chart for 0.7 seconds; it takes about 0.1.
- An older version's own address now opens the newest one, at `v0`: the site no longer serves the versions it replaced, nor their faults. A document set to `v0` or `latest` sees no difference. To stay on one version, host a copy: https://gristwidgets.com/docs/use/organisations/.

## 0.7.3 (2026-12-23)

- The dots that mark each group are five distinct colours (blue, orange, teal, violet, magenta), in the light theme and in the dark one. Before, they were five greys. A group from a Choice column keeps its colour in Grist.
- About 113 KB less to download when the widget opens: the copy of Grist's own code it ships is lighter.

## 0.7.2 (2026-12-22)

- In the task panel, a field that can't be edited (a formula, a list of references, attachments) reads as its column shows it: a date as your language writes it (a date and time on the column's clock), a reference as the row it points to, an attachment as its file's name. Before, it showed what Grist stores: a number for a date, a row number for a reference.
- If Grist refuses to give the table's columns again while a task opens, the chart keeps its colours and the panel its fields.
- A cell left as it was never blocks Save: text in a number column ("n/a") no longer keeps the other fields of its row from being saved.
- Text in a date and time column ("soon") no longer stops the widget when the task panel opens on its row.

## 0.7.1 (2026-12-22)

- A click on a bar opens its task even when the pointer moved a few pixels during the press. Before, a press that moved between 5 and 10 pixels neither opened the task nor moved the bar.
- Space on a bar opens its task, as Enter does.
- A column added to the table in Grist shows in the task panel the next time a task is opened, without reloading the page.
- When the open task leaves the chart, its panel closes, and it does not open again by itself when the task comes back.

## 0.7.0 (2026-12-22)

- A click on a bar, or Enter on it, selects the task's row in Grist (the widgets linked to the chart follow it) and opens that row in a side panel, the same form as the Kanban board's cards: every column of the table, each edited by its type, a formula shown but not edited, a link offered to open. Save writes what you changed; Delete asks first, then removes the row. Dragging a bar still moves it, without opening the panel. On a document open read-only, the panel shows the row without letting it change.
- The settings have a "Task form" section: switch a field off to hide it from the panel, and use the arrows to set the fields' order, for everyone using the document.

## 0.6.1 (2026-12-22)

- Under the title, counts of one read "1 task", "1 row" and "1 group", and "1 row without dates not shown". These counts are written the way your language writes numbers ("1,000", "1 000").

## 0.6.0 (2026-12-21)

- The messages around the chart (alerts, the column mapping's notices, the settings' "Back to widget") are in French too when your browser prefers French.
- When the chart opens, today stays where it belongs, a quarter into the view: it could open a pixel or so off while the page around the widget was still settling.
- The page shown when a pinned version's address is opened outside Grist now says such a version never gets a fix, and which address to use instead.
- Updated libraries (icons, styles, the build): no change in how it works.

## 0.5.3 (2026-12-11)

- Updated libraries (icons, styles, the build), and the bars' colours read from Grist by code the Kanban board shares: no change in how it works.

## 0.5.2 (2026-11-30)

- In Firefox, the chart is drawn down to its last row: below the height of the view, the timeline stayed grey, without its weeks, grid lines or bars, as soon as the chart was taller than the widget (more rows, or zoomed in). 0.5.1 didn't fix it in Firefox; this does, checked in Firefox and Chromium.

## 0.5.1 (2026-11-30)

- In Firefox, after zooming in, the bottom of the chart could stay blank, without bars or grid lines, below the height it first had. The timeline now takes its height from the chart itself, in every browser.

## 0.5.0 (2026-11-30)

- Every task is on the chart, however long the table: no more 50 tasks at a time, nor "Show more" buttons. Scroll the chart to reach the last rows; only the rows in view are drawn, so a table of thousands of tasks stays quick.

## 0.4.7 (2026-11-30)

- With more than 50 tasks, a "Show more tasks" button now also comes right after the last row shown, where you look for the rest when you scroll down. The chart still shows 50 tasks at a time, and the button in the header stays.

## 0.4.6 (2026-11-28)

- Built with the latest version of grist-widget-sdk: nothing changes on screen.

## 0.4.5 (2026-11-24)

- The settings' header is lighter: "Back to widget" is an outlined button at the top left, with "Settings" centred beside it.

## 0.4.4 (2026-11-22)

- The settings open in a view that fills the widget, easier to use in a small panel: a "Settings" header, a large "Back to widget" button, the reminder to click Save at the top of the section while the change isn't kept, then the settings.

## 0.4.3 (2026-11-22)

- The message to click Save is now a warning inside the configuration, easier to see, and it goes away when you close the configuration.

## 0.4.2 (2026-11-22)

- The configuration has no Apply button any more: choosing a default scale applies it at once. A notice at the top of the chart then says to click Save at the top of the section, Grist's own button, to keep it for everyone. It goes away with Grist's Revert, or when you hide it.

## 0.4.1 (2026-11-22)

- The configuration's button says Apply, not Save, and the view says what Grist does next: it keeps the new default scale as a draft of the widget, as it does for its sort and filters, until you click Save in the widget's header. Two buttons named Save, one after the other, were confusing.

## 0.4.0 (2026-11-22)

- A day scale: the timeline shows days, weeks or months.
- A default scale, the one the chart opens on, set in the widget's configuration: Grist's "Open configuration" and the chart's settings icon both open it. Without one, the chart opens on weeks, as before. The scale buttons change the view for the moment, without saving it.

## 0.3.2 (2026-11-21)

- No more linking alert ("Widget linking") in a section that follows no other, or that no section follows: the widget works either way.

## 0.3.1 (2026-11-21)

- The widget loads again: Grist started serving its plugin script as a development build that this widget's security policy refuses, which left every copy on "The Grist plugin did not load". The widget now ships its own copy of Grist's plugin script, a fixed version without that problem, and runs no script from anywhere else.

## 0.3.0 (2026-11-16)

- "Report a problem": when a change fails to save, or if the widget ever stops working, a link opens this widget's bug form, filled in with its name and version. Nothing is sent from your document: you write what you choose.
- If the widget stops working, it says so, with a button to reload it, instead of showing an empty panel.

## 0.2.0 (2026-11-16)

- A section of many tasks shows the first 50, in its order, with a button for the next ones: the chart stays quick with thousands of rows. Filter or sort the section to choose which come first.

## 0.1.2 (2026-11-15)

- The chart opens on today, rather than in the middle of the year, months away from the work.

## 0.1.1 (2026-11-15)

- The widget's page carries a Content Security Policy: only its own code and Grist's plugin API run in it, which keeps a document's content from running anything there.

## 0.1.0 (2026-11-15)

First release. Tasks on a timeline, grouped and in rows, coloured by status; drag a bar to move it, or its ends to change its dates.
