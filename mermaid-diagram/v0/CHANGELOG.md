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

- d75f818: A diagram with a link or a line break in a label is drawn: it stayed blank, without a word. A link opens in a new tab.
- d75f818: A cell hidden from you, or in error, is said to be so, where the widget called it empty or left out its arrow. A date and time is written on its column's time zone.
- 2d069f7: After a click on a client who has no row yet, the widget says that no row is selected: it went on showing the previous client's diagram.
- 0f4ac2a: The widget takes your Grist's colours, font and corners, and your organisation's style (from Grist 1.7.22), with no white page first. With a mouse, it is as compact as Grist's panels. A document can have its own theme for this site's widgets: paste it under "Theme", in the Kanban board's settings for example.
- d75f818: A message at the top no longer pushes the widget's bottom out of view.

## 0.4.3 (2026-12-25)

- Its parts are 4 px further apart, the spacing every widget of the catalog now has. Nothing else changes.

## 0.4.2 (2026-12-23)

- Nothing changes on screen.
- An older version's own address now opens the newest one, at `v0`: the site no longer serves the versions it replaced, nor their faults. A document set to `v0` or `latest` sees no difference. To stay on one version, host a copy: https://gristwidgets.com/docs/use/organisations/.

## 0.4.1 (2026-12-23)

- About 113 KB less to download when the widget opens: the copy of Grist's own code it ships is lighter. Nothing changes in how it works.

## 0.4.0 (2026-12-22)

- The messages around the widget (alerts, the column mapping's notices, the settings' "Back to widget") are in French too when your browser prefers French.
- The page shown when a pinned version's address is opened outside Grist now says such a version never gets a fix, and which address to use instead.
- Updated libraries, Mermaid 12.4 (which draws the diagrams) among them: no change in how it works.

## 0.3.5 (2026-12-04)

- Ships DOMPurify 3.5, which mermaid uses to clean the text of a diagram. It fixes two flaws of a cleaning mode mermaid never turns on, so no diagram was exposed: a precaution.
- Built with the latest versions of the libraries it uses (Vite, and the catalog's shared theme). Nothing changes on screen.

## 0.3.4 (2026-11-28)

- Built with the latest version of grist-widget-sdk: nothing changes on screen.

## 0.3.3 (2026-11-21)

- No more linking alert ("Widget linking") in a section that follows no other, or that no section follows: the widget works either way.

## 0.3.2 (2026-11-21)

- The widget loads again: Grist started serving its plugin script as a development build that this widget's security policy refuses, which left every copy on "The Grist plugin did not load". The widget now ships its own copy of Grist's plugin script, a fixed version without that problem, and runs no script from anywhere else.

## 0.3.1 (2026-11-16)

- A flowchart built from more rows than a diagram can hold (500 arrows) draws the first ones and says how many of how many are drawn, instead of an error about a setting nobody using the widget can change.

## 0.3.0 (2026-11-16)

- "Report a problem": when a change fails to save, or if the widget ever stops working, a link opens this widget's bug form, filled in with its name and version. Nothing is sent from your document: you write what you choose.
- If the widget stops working, it says so, with a button to reload it, instead of showing an empty panel.

## 0.2.2 (2026-11-16)

- A diagram larger than the panel can be scrolled from the keyboard: Tab reaches it.

## 0.2.1 (2026-11-15)

- The widget's page carries a Content Security Policy: only its own code and Grist's plugin API run in it, which keeps a document's content from running anything there.

## 0.2.0 (2026-11-15)

- Diagrams are now laid out by Dagre, Mermaid's classic layout. 0.1.0 used ELK, Mermaid 12's default, so a diagram's nodes may sit differently: the diagram itself, its text and its links don't change. A diagram can no longer ask for ELK in its front matter.
- ELK is no longer shipped with the widget: its licence (EPL-2.0 or GPL-3.0) is off the catalog's allow list.

## 0.1.0 (2026-11-15)

First release. A Mermaid diagram written in the selected row's cell, or a flowchart drawn from the rows' From and To columns.
