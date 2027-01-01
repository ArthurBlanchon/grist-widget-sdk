# Changelog

What changed in each version, for the people using the widget. Newest first.

## 0.20.0 (2027-01-01)

### Patch Changes

- c4ac594: A choice added to a column in Grist, or a row added to the table a reference points to, shows as soon as the person comes back to the widget: on the Kanban board, the new column is there without a reload. A widget made with `create-grist-widget` gets it with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, and has nothing else to change.

## 0.19.1 (2026-12-28)

No changes in this release.

## 0.19.0 (2026-12-28)

### Patch Changes

- 5e859d0: A column renamed in Grist, or given another type, while a widget is open is followed at once: its field in a form no longer turns empty, and the first screen no longer refuses it.
- 8636913: A document set to US dollars in another country's language, French for example, shows its amounts in dollars, as Grist does. A widget wrote them in euros, and a form refused "5 $".
- bb758fb: A widget that has just been saved in the document says so once, for 8 seconds. It said so at every opening for a minute, on each of its copies, and until a click: the notice hid the bottom of the widget, a chart's legend for example.

## 0.18.0 (2026-12-27)

### Patch Changes

- d75f818: Undo puts back only the cells that nobody has changed since, and says how many it left. It wrote the old values over a colleague's. If a row changes while you are confirming, nothing is written, and the widget asks you to look again.
- d75f818: The confirmation names the new value as the column shows it: `€1,000.50`, `09/03/2026`.
- d75f818: In the list of rows to choose from, a row whose name the access rules hide from you is shown by its number, `#2`, instead of "CENSORED".
- d75f818: A number is read as Grist's own cell reads it, in the document's language: in an English document, `1,234` is 1234. It was saved as 1.234: numbers typed so in the widget are worth checking.
- 42c61cd: A gear opens the widget's settings, which end with its version and "Report a problem". They were only in Grist's creator panel.
- 42c61cd: From Grist 1.7.22 on, the widget saves itself in your document when you give it full access, and says so. It then works without our site, and keeps its version until someone installs a newer one; a dot on its gear says when one changes something in it. Its settings return it to its address, as does one Undo right after. A widget installed before stays at its address until you click "Save in the document" in its settings. [More](https://gristwidgets.com/docs/use#saved-in-your-document).
- 0f4ac2a: The widget takes your Grist's colours, font and corners, and your organisation's style (from Grist 1.7.22), with no white page first. With a mouse, it is as compact as Grist's panels. A document can have its own theme for this site's widgets: paste it under "Theme", in the Kanban board's settings for example.
- d75f818: When Grist refuses a change, the reason is in your language: a read-only document, a hidden cell, a cell changed meanwhile, a row that is gone. It no longer pushes the widget's bottom out of view.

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
