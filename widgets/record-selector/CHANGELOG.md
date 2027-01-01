# Changelog

What changed in each version, for the people using the widget. Newest first.

## 0.20.0 (2027-01-01)

No changes in this release.

## 0.19.1 (2026-12-28)

### Patch Changes

- 5db5396: A widget with no settings yet, saved in the document or returned to its address, still has none: since 0.19.0, Grist's sort and filter menu said that it was customized.

## 0.19.0 (2026-12-28)

### Patch Changes

- bb758fb: A widget that has just been saved in the document says so once, for 8 seconds. It said so at every opening for a minute, on each of its copies, and until a click: the notice hid the bottom of the widget, a chart's legend for example.

## 0.18.0 (2026-12-27)

### Patch Changes

- d75f818: A title and a subtitle are written as Grist writes them: `2026-11-04`, no longer "Nov 4, 2026", and the search looks for that. A cell hidden from you or in error is shown as such, no longer as "Untitled".
- 42c61cd: A gear opens the widget's settings, which end with its version and "Report a problem". They were only in Grist's creator panel.
- d75f818: From Grist 1.7.22 on, the widget can be saved in your document: give it full access for a moment, then click "Save in the document" in its settings. It gives the access back, works without our site, and keeps its version until someone installs a newer one; a dot on its gear says when one changes something in it. Its settings return it to its address. [More](https://gristwidgets.com/docs/use#saved-in-your-document).
- 0f4ac2a: The widget takes your Grist's colours, font and corners, and your organisation's style (from Grist 1.7.22), with no white page first. With a mouse, it is as compact as Grist's panels. A document can have its own theme for this site's widgets: paste it under "Theme", in the Kanban board's settings for example.
- d75f818: A message at the top no longer pushes the widget's bottom out of view.

## 0.4.0 (2026-12-25)

- A row's title and subtitle are written as you read them: a date in your language, a toggle as Yes or No, a number with your decimal mark and no thousands separator, a list's items with commas.
- The search looks in what is written: a search for `2026-11-04` or `true` no longer finds a date or a toggle; a search for what the row shows does.
- Its parts are 4 px further apart, the spacing every widget of the catalog now has.

## 0.3.3 (2026-12-23)

- Nothing changes on screen.
- An older version's own address now opens the newest one, at `v0`: the site no longer serves the versions it replaced, nor their faults. A document set to `v0` or `latest` sees no difference. To stay on one version, host a copy: https://gristwidgets.com/docs/use/organisations/.

## 0.3.2 (2026-12-23)

- About 113 KB less to download when the widget opens: the copy of Grist's own code it ships is lighter. Nothing changes in how it works.

## 0.3.1 (2026-12-22)

- While searching, "35 of 1,200 rows" and "Showing the first 200 of 1,200 matching rows" write their counts the way your language writes numbers, as they already did when nothing is searched.

## 0.3.0 (2026-12-22)

- The messages around the widget (alerts, the column mapping's notices, the settings' "Back to widget") are in French too when your browser prefers French.
- A list of one row reads "1 row", not "1 rows". In French, zero takes the singular too ("0 ligne"). When nothing is searched, the count of the rows is written the way your language writes numbers ("1,200 rows").
- The page shown when a pinned version's address is opened outside Grist now says such a version never gets a fix, and which address to use instead.
- Updated libraries (icons, styles, the build): no change in how it works.

## 0.2.4 (2026-12-11)

- Updated libraries (icons, styles, the build): no change in how it works.

## 0.2.3 (2026-11-28)

- Built with the latest version of grist-widget-sdk: nothing changes on screen.

## 0.2.2 (2026-11-21)

- The alert shown while no section follows it now says how to link one: SELECT BY, in that section's panel, Data.

## 0.2.1 (2026-11-21)

- The widget loads again: Grist started serving its plugin script as a development build that this widget's security policy refuses, which left every copy on "The Grist plugin did not load". The widget now ships its own copy of Grist's plugin script, a fixed version without that problem, and runs no script from anywhere else.

## 0.2.0 (2026-11-16)

- "Report a problem": when a change fails to save, or if the widget ever stops working, a link opens this widget's bug form, filled in with its name and version. Nothing is sent from your document: you write what you choose.
- If the widget stops working, it says so, with a button to reload it, instead of showing an empty panel.

## 0.1.1 (2026-11-15)

- The widget's page carries a Content Security Policy: only its own code and Grist's plugin API run in it, which keeps a document's content from running anything there.

## 0.1.0 (2026-11-14)

First release. Find a row by typing part of its name, and pick it: linked widgets follow.
