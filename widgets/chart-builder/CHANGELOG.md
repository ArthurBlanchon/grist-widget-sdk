# Changelog

What changed in each version, for the people using the widget. Newest first.

## 0.19.1 (2026-12-28)

No changes in this release.

## 0.19.0 (2026-12-28)

### Patch Changes

- 2e759cb: One long name under a chart, "Ressources humaines", goes on two lines. It slanted all the others, and took a quarter of the chart's height. Names still slant where even two lines aren't enough, in a narrow panel for example.
- a647e8c: A series has its column's own name, "Dépensé" where it read "Depense", and its numbers their column's format: `18 400 €`, `12 %`, in the legend, the tooltip and the axis. The chart notes both when it keeps the columns it proposes, or is saved in your document. For a chart you already have, once it runs this version: give it full access in Grist's panel, then click "Save in the document" or "Return to its address", whichever its settings end with. Do the same after you rename or format a column. Nothing is noted of a column that an access rule can hide from someone, nor of any while the document publishes a form: others could read it. Do the same after adding either: until the next save, the ids of the table and the column, the label and the number format stay readable, never the values.
- 14743a1: While the chart proposes its columns, a column renamed in Grist, or given another type, is no longer refused.
- bb758fb: A widget that has just been saved in the document says so once, for 8 seconds. It said so at every opening for a minute, on each of its copies, and until a click: the notice hid the bottom of the widget, a chart's legend for example.

## 0.18.0 (2026-12-27)

### Patch Changes

- d75f818: The type of chart and its total are chosen in the settings: the gear at the bottom right of the chart, or "Open configuration" in Grist's panel. The buttons above the chart are gone, and what you had chosen stays. An average or a count is now said after each series' name.
- d75f818: A chart that you add proposes its columns. It finds numbers in your table, and what to group them by, and shows the chart they make, with your own rows. If one is wrong, pick another in its list: the chart follows. "Use these columns" asks for full access, in Grist's panel, to keep them: the widget writes once, then only reads its table again. If you refuse, choose the same columns in that panel. A chart that already has its columns doesn't change.
- d75f818: From Grist 1.7.22 on, the same write saves the chart in your document, and the chart says so. One Undo right after takes back the columns and the save, a second one the access. The chart works without our site, and keeps its version until someone installs a newer one; a dot on its gear says when one changes something in it. Its settings return it to its address. A chart installed before, or whose columns you chose in Grist's panel, stays at its address: to save it, give it full access for a moment, then click "Save in the document" in its settings. [More](https://gristwidgets.com/docs/use#saved-in-your-document).
- d75f818: Click a bar, a slice or a point to show its rows alone in the other views of the page: in Grist's panel, choose the chart in each view's "Select by". The same click again, or Escape, brings every row back; the arrow keys and Enter do it too. A chart of a summary table can't.
- d75f818: A cell that holds no number (hidden from you, in error, a text) no longer counts as 0: a line above the chart says how many the totals leave out. A category without any number has no total, and a line shows where numbers are missing, however long it is.
- d75f818: Two clients of the same name are two bars, "Dupont" and "Dupont (2)": their amounts were added up. By a column of files, a category is a number of files ("2 files"), no longer the files' internal numbers. A date and time counts on the day that its column shows.
- d75f818: A pie can be read: its five largest slices and "Other", each with its name and its number in the legend, and the sum of the negative totals, which a pie can't draw, under them. On every chart, names no longer overlap, numbers have their separators, and a stack puts its negative numbers under the axis.
- 0f4ac2a: The widget takes your Grist's colours, font and corners, and your organisation's style (from Grist 1.7.22), with no white page first. With a mouse, it is as compact as Grist's panels. A document can have its own theme for this site's widgets: paste it under "Theme", in the Kanban board's settings for example.
- d75f818: The widget's settings open from its gear too. Each can go back to its default, says why it refuses a value, and keeps what you type when you click elsewhere. They end with "Report a problem".
- d75f818: A message at the top no longer pushes the widget's bottom out of view.

## 0.5.2 (2026-12-25)

- Its parts are 4 px further apart, the spacing every widget of the catalog now has. Nothing else changes.

## 0.5.1 (2026-12-23)

- Nothing changes on screen.
- An older version's own address now opens the newest one, at `v0`: the site no longer serves the versions it replaced, nor their faults. A document set to `v0` or `latest` sees no difference. To stay on one version, host a copy: https://gristwidgets.com/docs/use/organisations/.

## 0.5.0 (2026-12-23)

- Asks only to read the table, no longer for full access to the document. Where you already gave it full access, nothing changes.
- Without full access, a series is named after its column's ID in Grist, not its label: `Net_revenue` reads "Net revenue", and an accent or a symbol of the label is missing. To show the labels, give the widget full access in its settings in Grist.
- The series are five distinct colours (blue, orange, teal, violet, magenta), in the light theme and in the dark one. Before, they were five greys.
- About 113 KB less to download when the widget opens: the copy of Grist's own code it ships is lighter.

## 0.4.0 (2026-12-22)

- The messages around the widget (alerts, the column mapping's notices, the settings' "Back to widget") are in French too when your browser prefers French.
- The page shown when a pinned version's address is opened outside Grist now says such a version never gets a fix, and which address to use instead.
- Updated libraries, Recharts 3.11 (which draws the charts) among them: no change in how it works.

## 0.3.5 (2026-12-11)

- Updated libraries (icons, styles, the build): no change in how it works.

## 0.3.4 (2026-11-28)

- Built with the latest version of grist-widget-sdk: nothing changes on screen.

## 0.3.3 (2026-11-26)

- A list label that holds the choice "L" (a size, say) keeps it: `L, M` was drawn as `M`.

## 0.3.2 (2026-11-21)

- No more linking alert ("Widget linking") in a section that follows no other, or that no section follows: the widget works either way.

## 0.3.1 (2026-11-21)

- The widget loads again: Grist started serving its plugin script as a development build that this widget's security policy refuses, which left every copy on "The Grist plugin did not load". The widget now ships its own copy of Grist's plugin script, a fixed version without that problem, and runs no script from anywhere else.
- Built with Recharts 3.10: the charts look the same.

## 0.3.0 (2026-11-16)

- "Report a problem": when a change fails to save, or if the widget ever stops working, a link opens this widget's bug form, filled in with its name and version. Nothing is sent from your document: you write what you choose.
- If the widget stops working, it says so, with a button to reload it, instead of showing an empty panel.

## 0.2.0 (2026-11-16)

- Grouped by a column of many values, the chart stays readable and quick with thousands of rows, and every row still counts:
  - dates, numbers, and line, area or combined charts: past 120 points, neighbours are put together, in order, under "first – last";
  - other categories (a customer, a project): past 30, the chart shows the 29 largest, losses as much as gains, and the others as one "Other".

## 0.1.1 (2026-11-15)

- The widget's page carries a Content Security Policy: only its own code and Grist's plugin API run in it, which keeps a document's content from running anything there.
- Its options now carry their version, so a later version can change how it keeps them without losing yours.

## 0.1.0 (2026-11-15)

First release. Bar, line, area, pie, radar or combined charts of a table, grouped by a column, in the theme's colours.
