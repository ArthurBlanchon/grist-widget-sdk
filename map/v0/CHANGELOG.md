# Changelog

What changed in each version, for the people using the widget. Newest first.

## 0.20.0 (2027-01-01)

No changes in this release.

## 0.19.1 (2026-12-28)

No changes in this release.

## 0.19.0 (2026-12-28)

No changes in this release.

## 0.18.0 (2026-12-27)

### Patch Changes

- d75f818: A value hidden from you, in error or that isn't a number no longer counts as 0 in its country's colour: it is left out, and the widget says how many are.
- 0f4ac2a: The widget takes your Grist's colours, font and corners, and your organisation's style (from Grist 1.7.22), with no white page first. With a mouse, it is as compact as Grist's panels. A document can have its own theme for this site's widgets: paste it under "Theme", in the Kanban board's settings for example.
- d75f818: A message at the top no longer pushes the widget's bottom out of view.

## 0.5.2 (2026-12-25)

- Nothing changes on screen: the widget draws in the catalog's common page frame.

## 0.5.1 (2026-12-23)

- Nothing changes on screen.
- An older version's own address now opens the newest one, at `v0`: the site no longer serves the versions it replaced, nor their faults. A document set to `v0` or `latest` sees no difference. To stay on one version, host a copy: https://gristwidgets.com/docs/use/organisations/.

## 0.5.0 (2026-12-23)

- When the base map can't be reached from your network (its host is blocked, or doesn't answer within ten seconds), the points or the countries are shown without it, and the widget says so. Before, the map never finished loading.
- France, Norway, Taiwan and Kosovo are coloured like the other countries. Before, their rows were counted but the country stayed blank.
- Categories are told apart by five distinct colours (blue, orange, teal, violet, magenta), in the light theme and in the dark one, and the countries go from a light blue to a dark one (the other way in the dark theme). Before, both were greys.
- About 113 KB less to download when the widget opens: the copy of Grist's own code it ships is lighter.

## 0.4.0 (2026-12-22)

- The messages around the widget (alerts, the column mapping's notices, the settings' "Back to widget") are in French too when your browser prefers French.
- A count of one reads "1 point", "1 country" and "1 row without valid coordinates not shown". In French, zero takes the singular too ("0 point").
- The page shown when a pinned version's address is opened outside Grist now says such a version never gets a fix, and which address to use instead.
- Updated libraries, MapLibre GL 6.21 (which draws the map) among them: no change in how it works.

## 0.3.5 (2026-12-11)

- Updated libraries, MapLibre GL 6.19 (which draws the map) among them: no change in how it works.

## 0.3.4 (2026-11-28)

- Built with the latest version of grist-widget-sdk: nothing changes on screen.

## 0.3.3 (2026-11-26)

- A list label or category that holds the choice "L" (a size, say) keeps it: every "L" in it was left out.

## 0.3.2 (2026-11-21)

- No more linking alert ("Widget linking") in a section that follows no other, or that no section follows: the widget works either way.

## 0.3.1 (2026-11-21)

- The widget loads again: Grist started serving its plugin script as a development build that this widget's security policy refuses, which left every copy on "The Grist plugin did not load". The widget now ships its own copy of Grist's plugin script, a fixed version without that problem, and runs no script from anywhere else.
- Built with MapLibre 6.18, which fixes how icons scale with their labels and how the map keeps turning after you rotate it.

## 0.3.0 (2026-11-16)

- "Report a problem": when a change fails to save, or if the widget ever stops working, a link opens this widget's bug form, filled in with its name and version. Nothing is sent from your document: you write what you choose.
- If the widget stops working, it says so, with a button to reload it, instead of showing an empty panel.

## 0.2.0 (2026-11-16)

- With more categories than the theme has colours (five), the five with the most points keep their own colour and the others are one "Others" group, in a neutral colour, last in the legend: no two categories share a colour, and the map stays readable and quick with thousands of rows. Each point's card still names its own category.

## 0.1.2 (2026-11-15)

- The widget's page carries a Content Security Policy: only its own code and Grist's plugin API run in it, which keeps a document's content from running anything there.

## 0.1.1 (2026-11-15)

- Map tiles draw again: MapLibre 6's worker is now bundled with the widget, where it failed to load.

## 0.1.0 (2026-11-15)

First release. Rows as points by their coordinates, coloured by category and clustered; or countries coloured by a value.
