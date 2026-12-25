# Changelog

What changed in each version, for the people using the widget. Newest first.

## 0.4.0 (2026-12-25)

- A Reference column's new value is chosen among the rows it can point to, and named by that row before you confirm. A text column set to wrap takes several lines.
- Undo puts back what each cell held (a reference's row, a time with its seconds, text in a date column), on the column it changed. It is offered only while that column is mapped.
- A row whose cell the document's access rules hide from you is never written: the widget leaves it out and says how many rows are.
- The rows a change would touch are counted on what the table holds now. When the table, or the rows a reference can point to, can't be read, the widget says so and offers Try again.

## 0.3.4 (2026-12-23)

- Nothing changes on screen.
- An older version's own address now opens the newest one, at `v0`: the site no longer serves the versions it replaced, nor their faults. A document set to `v0` or `latest` sees no difference. To stay on one version, host a copy: https://gristwidgets.com/docs/use/organisations/.

## 0.3.3 (2026-12-23)

- About 113 KB less to download when the widget opens: the copy of Grist's own code it ships is lighter. Nothing changes in how it works.

## 0.3.2 (2026-12-22)

- Mapping another column starts again: a value typed for the first column is no longer offered for the next one.
- A date and time column holding text ("soon") no longer stops the widget, and Undo puts text a date column held back as that text, never as a date read from it.

## 0.3.1 (2026-12-22)

- The confirmation reads "… on the only row this section shows?" with one row in the section, not "on 1 of the 1 rows", and "… on 2 of the 3 rows?" otherwise, its counts written the way your language writes numbers ("5,000", "5 000").

## 0.3.0 (2026-12-22)

- The messages around the widget (alerts, the column mapping's notices, the settings' "Back to widget") are in French too when your browser prefers French.
- One row reads "1 row", not "1 rows": in the line that says what the change applies to, on the button and in the message once it is done. In French, zero takes the singular too ("0 ligne"). These counts are written the way your language writes numbers ("1,000", "1 000").
- The page shown when a pinned version's address is opened outside Grist now says such a version never gets a fix, and which address to use instead.
- Updated libraries (icons, styles, the build): no change in how it works.

## 0.2.5 (2026-12-11)

- Updated libraries (icons, styles, the build): no change in how it works.

## 0.2.4 (2026-11-28)

- Built with the latest version of grist-widget-sdk: nothing changes on screen.

## 0.2.3 (2026-11-26)

- A ChoiceList whose first choice is "L" (a size, say) keeps it: the field read it without that choice, so Undo would put back the list without it.

## 0.2.2 (2026-11-21)

- No more linking alert ("Widget linking") in a section that follows no other, or that no section follows: the widget works either way.

## 0.2.1 (2026-11-21)

- The widget loads again: Grist started serving its plugin script as a development build that this widget's security policy refuses, which left every copy on "The Grist plugin did not load". The widget now ships its own copy of Grist's plugin script, a fixed version without that problem, and runs no script from anywhere else.

## 0.2.0 (2026-11-16)

- "Report a problem": when a change fails to save, or if the widget ever stops working, a link opens this widget's bug form, filled in with its name and version. Nothing is sent from your document: you write what you choose.
- If the widget stops working, it says so, with a button to reload it, instead of showing an empty panel.

## 0.1.1 (2026-11-15)

- The widget's page carries a Content Security Policy: only its own code and Grist's plugin API run in it, which keeps a document's content from running anything there.

## 0.1.0 (2026-11-15)

First release. Set one column to one value on every row the section shows, after a confirmation, in one action that can be undone.
