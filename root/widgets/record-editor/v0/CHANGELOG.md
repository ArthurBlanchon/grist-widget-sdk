# Changelog

What changed in each version, for the people using the widget. Newest first.

## 0.20.0 (2027-01-01)

### Patch Changes

- c4ac594: A choice added to a column in Grist, or a row added to the table a reference points to, shows as soon as the person comes back to the widget: on the Kanban board, the new column is there without a reload. A widget made with `create-grist-widget` gets it with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, and has nothing else to change.
- 5ff4b0a: A Reference List column is edited in a row's form, on the Kanban board, the Gantt chart and the Record editor: each row it points to is named as the column shows it, with a button that takes it out, and a list of the table's other rows adds one. Until now it was shown as text. In a Choice List field, a chosen choice is filled and ticked, so it no longer looks like the others. Nothing to do in a document. A widget made with `create-grist-widget` gets it with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`; one that gives `FieldControl` its `labels` may add `add` and `remove` to name the list and its buttons.

## 0.19.1 (2026-12-28)

No changes in this release.

## 0.19.0 (2026-12-28)

### Patch Changes

- 7ef54d0: An attached picture the browser can't draw (a TIFF, a damaged file) shows as a file with its type, not as a broken image.
- 5e859d0: A column renamed in Grist, or given another type, while a widget is open is followed at once: its field in a form no longer turns empty, and the first screen no longer refuses it.
- 8636913: A document set to US dollars in another country's language, French for example, shows its amounts in dollars, as Grist does. A widget wrote them in euros, and a form refused "5 $".
- 477dd5c: Save waits for every file on its way. If you left a row while a large file was uploading, came back to it and added a small one, Save was offered as soon as the small one arrived: pressed then, it saved the row without the large file, and nothing said so.
- bb758fb: A widget that has just been saved in the document says so once, for 8 seconds. It said so at every opening for a minute, on each of its copies, and until a click: the notice hid the bottom of the widget, a chart's legend for example.

## 0.18.0 (2026-12-27)

### Patch Changes

- d75f818: On a page where you choose a client in a list, the form stayed on the previous client's row when the one you chose had none yet, and Save wrote there. It now says that no row is selected, and keeps what you had typed for when you come back to its row. If you have such a page, check its rows.
- d75f818: A row added with "New" that the page doesn't show, because it has no client yet for example, stays open, and the widget says so. The form went back to another row without a word, and the row was easily added twice.
- d75f818: Linked to the Chart builder, the form shows the first row of the bar that you click. Cancel also drops a file still being sent: it came back in the form, or in the next new row.
- d75f818: When a colleague changed a field that you are changing too, Save no longer writes over theirs: the form shows the two values, and you choose. A field that you didn't touch takes theirs.
- d75f818: A number is read as Grist's own cell reads it, in the document's language: in an English document, `1,234` is 1234. It was saved as 1.234: numbers typed so in the widget are worth checking.
- 2d069f7: A text of several lines keeps its line breaks when you change it in the form, even if its column doesn't wrap its text.
- 42c61cd: From Grist 1.7.22 on, the widget saves itself in your document when you give it full access, and says so. It then works without our site, and keeps its version until someone installs a newer one; a dot on its gear says when one changes something in it. Its settings return it to its address, as does one Undo right after. A widget installed before stays at its address until you click "Save in the document" in its settings. [More](https://gristwidgets.com/docs/use#saved-in-your-document).
- 0f4ac2a: The widget takes your Grist's colours, font and corners, and your organisation's style (from Grist 1.7.22), with no white page first. With a mouse, it is as compact as Grist's panels. A document can have its own theme for this site's widgets: paste it under "Theme", in the Kanban board's settings for example.
- d75f818: In the settings, a field of the form can be "Required" or "Read-only". While no column is mapped to Fields, the form now also shows the columns that Grist fills in by itself, such as "Created by" and "Created at": hide them there if you don't want them.
- d75f818: The widget's settings open from its gear too. Each can go back to its default, says why it refuses a value, and keeps what you type when you click elsewhere. They end with "Report a problem".
- d75f818: When Grist refuses a change, the reason is in your language: a read-only document, a hidden cell, a cell changed meanwhile, a row that is gone. It no longer pushes the widget's bottom out of view.
- d75f818: In a document with access rules, everyone who can open a file sees its name: only an owner did, the others read `#7`. Everyone sees the table's columns in the same order, unless the settings give another. In a list of rows to choose from, a row whose name is hidden from you is shown by its number, `#2`.
- d75f818: Once the widget has full access, its page can reach only your document's Grist server and the site it comes from. It could reach any server until now, and still can on a Grist whose API and pages have two addresses.
- d75f818: About 167 KB to download when the widget opens, from 135 in 0.5.0; most of it is shared with the other widgets, and downloaded once.

## 0.5.0 (2026-12-25)

- An Attachments column is a files field, where it listed file names: the row's files with their names, an image as its thumbnail (the first twelve, the rest when asked); a file opens large (an image or a PDF, each with its download, another type as a link to download), the next and the previous a key away; files are added by a button, a drop or a paste, and uploaded at once; a file is removed by its button. The cell changes on Save, which waits for a file on its way. A document open read-only shows the files, with nothing to add or remove.
- To read and add those files, the widget now calls the document's own Grist server, with the short-lived access token Grist gives a widget with full access, which it already asked for. These are its only network calls. Its Content Security Policy now allows calls to web servers, because no build can know your Grist's address; the widget calls only your Grist.
- A cell the document's access rules hide from you reads `CENSORED`, as in Grist, whatever its column's type; it can't be edited and Save never writes it.
- In a field that can't be edited (a formula), a number reads as its column's format in Grist gives it: separators, a percentage, a currency the column names, its decimals.
- About 22 KB more to download when the widget opens (135 KB): the window a file opens in.

## 0.4.2 (2026-12-23)

- Nothing changes on screen.
- An older version's own address now opens the newest one, at `v0`: the site no longer serves the versions it replaced, nor their faults. A document set to `v0` or `latest` sees no difference. To stay on one version, host a copy: https://gristwidgets.com/docs/use/organisations/.

## 0.4.1 (2026-12-23)

- About 113 KB less to download when the widget opens: the copy of Grist's own code it ships is lighter. Nothing changes in how it works.

## 0.4.0 (2026-12-22)

- Fields no longer has to be mapped. With no column mapped to Fields, the form shows every column of the table, and Save writes only the cells you changed.
- In that mode the settings (Grist's "Open configuration") have a "Form" section: hide a field or move it up or down, for everyone using the document.
- A document that maps columns to Fields keeps its form: the mapping decides which fields show, and the settings say so.
- A field that can't be edited reads as its column shows it: a formula of type Date or DateTime as your language writes dates (a date and time on the column's clock), attachments as their files' names. With no column mapped, a reference reads as the row it points to.
- A cell left as it was never blocks Save: text in a number column ("n/a") no longer keeps the other fields of its row from being saved.
- Text in a date and time column ("soon") no longer stops the widget when the form opens on its row.

## 0.3.0 (2026-12-22)

- The messages around the widget (alerts, the column mapping's notices, the settings' "Back to widget") are in French too when your browser prefers French.
- The page shown when a pinned version's address is opened outside Grist now says such a version never gets a fix, and which address to use instead.
- Updated libraries (icons, styles, the build): no change in how it works.

## 0.2.6 (2026-12-11)

- Updated libraries (icons, styles, the build): no change in how it works.

## 0.2.5 (2026-12-01)

- Nothing changes in how it works: its form is now shared with the Kanban board's side panel, so a fix to one reaches both.

## 0.2.4 (2026-11-28)

- A ChoiceList whose first choice is "E" (a grade, say) shows its choices: the form took the cell for a formula error and showed none selected.

## 0.2.3 (2026-11-26)

- A ChoiceList whose first choice is "L" (a size, say) keeps it: the form showed it without that choice, and Save then wrote the list without it.

## 0.2.2 (2026-11-21)

- The alert shown while its section follows no other now says where to link it: SELECT BY, in the widget's panel, Data.

## 0.2.1 (2026-11-21)

- The widget loads again: Grist started serving its plugin script as a development build that this widget's security policy refuses, which left every copy on "The Grist plugin did not load". The widget now ships its own copy of Grist's plugin script, a fixed version without that problem, and runs no script from anywhere else.

## 0.2.0 (2026-11-16)

- "Report a problem": when a change fails to save, or if the widget ever stops working, a link opens this widget's bug form, filled in with its name and version. Nothing is sent from your document: you write what you choose.
- If the widget stops working, it says so, with a button to reload it, instead of showing an empty panel.

## 0.1.2 (2026-11-15)

- A reference field shows the row it points to. Grist sends a reference as the text its column shows (a name), so the field was empty for any reference showing a column; the widget now reads the row ids from the table.

## 0.1.1 (2026-11-15)

- The widget's page carries a Content Security Policy: only its own code and Grist's plugin API run in it, which keeps a document's content from running anything there.

## 0.1.0 (2026-11-14)

First release. Edit the selected row in a form, each field typed by its Grist column, with Save and Cancel; or add a row.
