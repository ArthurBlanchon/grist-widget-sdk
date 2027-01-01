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

- d75f818: Sum, average, minimum or maximum is chosen in the settings (the gear), no longer with four buttons above the groups. What you had chosen stays, and the widget says when a figure isn't a sum.
- d75f818: Names and labels are written as Grist writes them: `2026-01-05`, no longer "Jan 5, 2026". Files group by how many a row has, and numbers in order of value. A cell hidden from you or in error is shown as such, and a line says what the totals leave out.
- d75f818: On a summary table, a total can no longer be clicked: it showed the rows of another group in the linked widgets. A row still can.
- d75f818: From Grist 1.7.22 on, the widget can be saved in your document: give it full access for a moment, then click "Save in the document" in its settings. It gives the access back, works without our site, and keeps its version until someone installs a newer one; a dot on its gear says when one changes something in it. Its settings return it to its address. [More](https://gristwidgets.com/docs/use#saved-in-your-document).
- 0f4ac2a: The widget takes your Grist's colours, font and corners, and your organisation's style (from Grist 1.7.22), with no white page first. With a mouse, it is as compact as Grist's panels. A document can have its own theme for this site's widgets: paste it under "Theme", in the Kanban board's settings for example.
- d75f818: The widget's settings open from its gear too. Each can go back to its default, says why it refuses a value, and keeps what you type when you click elsewhere. They end with "Report a problem".
- d75f818: A message at the top no longer pushes the widget's bottom out of view.

## 0.6.0 (2026-12-25)

- A group, a pivot heading and a row's label are named as you read the value: a date by its day in your language, a toggle as Yes or No, a number with your decimal mark. A row's label keeps a date and time's time.
- A date and time groups by its day on its column's time zone, where its label reads it. It grouped by its day in UTC: in a New York column, 11:30 PM on 4 November stood under 5 November.
- A row that opens on a click has the theme's hover and focus ring.

## 0.5.1 (2026-12-23)

- Nothing changes on screen.
- An older version's own address now opens the newest one, at `v0`: the site no longer serves the versions it replaced, nor their faults. A document set to `v0` or `latest` sees no difference. To stay on one version, host a copy: https://gristwidgets.com/docs/use/organisations/.

## 0.5.0 (2026-12-23)

- The total you choose (sum, average, minimum or maximum) can be kept: save the widget in Grist, as for its other settings, and it opens on that total. Before, it went back to the sum each time.
- About 113 KB less to download when the widget opens: the copy of Grist's own code it ships is lighter.

## 0.4.0 (2026-12-22)

- The messages around the widget (alerts, the column mapping's notices, the settings' "Back to widget") are in French too when your browser prefers French.
- A count of one reads "1 row", not "1 rows", and so do the buttons that show more rows, groups or columns ("Show 1 more row").
- The page shown when a pinned version's address is opened outside Grist now says such a version never gets a fix, and which address to use instead.
- Updated libraries (icons, styles, the build): no change in how it works.

## 0.3.6 (2026-12-11)

- Updated libraries (icons, styles, the build): no change in how it works.

## 0.3.5 (2026-11-28)

- Built with the latest version of grist-widget-sdk: nothing changes on screen.

## 0.3.4 (2026-11-26)

- A ChoiceList row whose first choice is "L" (a size, say) is counted under L too: it was counted only under its other choices.

## 0.3.3 (2026-11-21)

- No more linking alert ("Widget linking") in a section that follows no other, or that no section follows: the widget works either way.

## 0.3.2 (2026-11-21)

- The widget loads again: Grist started serving its plugin script as a development build that this widget's security policy refuses, which left every copy on "The Grist plugin did not load". The widget now ships its own copy of Grist's plugin script, a fixed version without that problem, and runs no script from anywhere else.

## 0.3.1 (2026-11-16)

- In a pivot table, a screen reader now reads each cell's total with it ("Travel, July: 70"), and the grand total too: before, only the row and column totals carried their number.

## 0.3.0 (2026-11-16)

- "Report a problem": when a change fails to save, or if the widget ever stops working, a link opens this widget's bug form, filled in with its name and version. Nothing is sent from your document: you write what you choose.
- If the widget stops working, it says so, with a button to reload it, instead of showing an empty panel.

## 0.2.0 (2026-11-16)

- With many groups (a customer, a project), the view shows 50 at a time, an open group its first 10 rows, and a pivot table its first 20 columns, each with a button for the next and how many are not shown yet. Totals still count every row: the view stays quick with thousands of rows.

## 0.1.1 (2026-11-15)

- The widget's page carries a Content Security Policy: only its own code and Grist's plugin API run in it, which keeps a document's content from running anything there.

## 0.1.0 (2026-11-14)

First release. Rows grouped by a column, with counts and totals; with a second column, a pivot table. Clicking a group filters the linked widgets.
