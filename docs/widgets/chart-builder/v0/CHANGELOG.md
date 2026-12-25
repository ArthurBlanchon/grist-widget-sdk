# Changelog

What changed in each version, for the people using the widget. Newest first.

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
