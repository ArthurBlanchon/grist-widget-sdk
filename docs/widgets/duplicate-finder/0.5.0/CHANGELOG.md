# Changelog

What changed in each version, for the people using the widget. Newest first.

## 0.5.0 (2026-12-25)

- In a group, each row's keys are written as you read them: a date in your language, a toggle as Yes or No, a number with your decimal mark, a list's items with commas, and "(blank)" for an empty one.
- The radio buttons are the theme's, not the browser's.

## 0.4.2 (2026-12-23)

- Nothing changes on screen.
- An older version's own address now opens the newest one, at `v0`: the site no longer serves the versions it replaced, nor their faults. A document set to `v0` or `latest` sees no difference. To stay on one version, host a copy: https://gristwidgets.com/docs/use/organisations/.

## 0.4.1 (2026-12-23)

- About 113 KB less to download when the widget opens: the copy of Grist's own code it ships is lighter. Nothing changes in how it works.

## 0.4.0 (2026-12-22)

- The messages around the widget (alerts, the column mapping's notices, the settings' "Back to widget") are in French too when your browser prefers French.
- Counts of one read as they should: "1 group of duplicates", "1 row deleted", "1 blank cell of row 3 is filled", "1 reference in Orders moves to row 3". In French, zero takes the singular too ("0 ligne"). These counts are written the way your language writes numbers ("1,000", "1 000").
- The page shown when a pinned version's address is opened outside Grist now says such a version never gets a fix, and which address to use instead.
- Updated libraries (icons, styles, the build): no change in how it works.

## 0.3.5 (2026-12-11)

- Updated libraries (icons, styles, the build): no change in how it works.

## 0.3.4 (2026-11-28)

- Built with the latest version of grist-widget-sdk: nothing changes on screen.

## 0.3.3 (2026-11-26)

- A list holding the choice "L" (a size, say) is compared, and counted as filled, with that choice: every "L" in it was left out, so `L, M` and `M` looked the same.

## 0.3.2 (2026-11-21)

- No more linking alert ("Widget linking") in a section that follows no other, or that no section follows: the widget works either way.

## 0.3.1 (2026-11-21)

- The widget loads again: Grist started serving its plugin script as a development build that this widget's security policy refuses, which left every copy on "The Grist plugin did not load". The widget now ships its own copy of Grist's plugin script, a fixed version without that problem, and runs no script from anywhere else.

## 0.3.0 (2026-11-16)

- "Report a problem": when a change fails to save, or if the widget ever stops working, a link opens this widget's bug form, filled in with its name and version. Nothing is sent from your document: you write what you choose.
- If the widget stops working, it says so, with a button to reload it, instead of showing an empty panel.

## 0.2.0 (2026-11-16)

- Many duplicates are listed 20 groups at a time, with a button for the next ones, and 10 rows in a group (the kept one always among them): the widget stays quick with thousands of rows. Merging a group still merges every row in it.

## 0.1.2 (2026-11-15)

- The row kept by default is the one with the most filled cells. Grist sends a mapped widget only its key columns, so the first row of a group always won; the widget now counts the whole row, read from the table.

## 0.1.1 (2026-11-15)

- The widget's page carries a Content Security Policy: only its own code and Grist's plugin API run in it, which keeps a document's content from running anything there.

## 0.1.0 (2026-11-15)

First release. Find the rows that are the same on key columns, exactly or approximately, and merge them; with a data-quality report per column.
