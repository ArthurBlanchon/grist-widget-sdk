# Changelog

What changed in each version, for the people using the widget. Newest first.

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
