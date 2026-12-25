# Changelog

What changed in each version, for the people using the widget. Newest first.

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
