# Changelog

What changed in each version, for the people using the widget. Newest first.

## 0.20.0 (2027-01-01)

No changes in this release.

## 0.19.1 (2026-12-28)

No changes in this release.

## 0.19.0 (2026-12-28)

### Patch Changes

- 7ef54d0: An attached picture the browser can't draw (a TIFF, a damaged file) shows as a file with its type, not as a broken image.

## 0.18.0 (2026-12-27)

### Patch Changes

- d75f818: After a click on a client who has no row yet, the widget says that no row is selected: it went on showing the previous client's files. Linked to the Chart builder, it shows the files of the first row of the bar that you click.
- d75f818: The "Viewer" and "Gallery" buttons change the view for you only, and for now. What the widget opens on, for everyone, is in its settings (the gear).
- d75f818: Files that the access rules hide from you are said to be hidden, where the widget said that the row had none.
- 0f4ac2a: The widget takes your Grist's colours, font and corners, and your organisation's style (from Grist 1.7.22), with no white page first. With a mouse, it is as compact as Grist's panels. A document can have its own theme for this site's widgets: paste it under "Theme", in the Kanban board's settings for example.
- d75f818: The widget's settings open from its gear too. Each can go back to its default, says why it refuses a value, and keeps what you type when you click elsewhere. They end with "Report a problem".
- d75f818: A message at the top no longer pushes the widget's bottom out of view.
- d75f818: In a document with access rules, everyone who can open a file sees its name. Only an owner did: the others read `#7`.
- d75f818: Once the widget has full access, its page can reach only your document's Grist server and the site it comes from. It could reach any server until now, and still can on a Grist whose API and pages have two addresses.

## 0.3.3 (2026-12-25)

- In the gallery, a file that isn't an image shows an icon and its type (PDF, XLSX), where its tile said "File". Nothing else changes: the tiles and the previews are now the catalog's shared components, the ones the Record editor's files field uses.

## 0.3.2 (2026-12-23)

- Nothing changes on screen.
- An older version's own address now opens the newest one, at `v0`: the site no longer serves the versions it replaced, nor their faults. A document set to `v0` or `latest` sees no difference. To stay on one version, host a copy: https://gristwidgets.com/docs/use/organisations/.

## 0.3.1 (2026-12-23)

- About 113 KB less to download when the widget opens: the copy of Grist's own code it ships is lighter. Nothing changes in how it works.

## 0.3.0 (2026-12-22)

- The messages around the widget (alerts, the column mapping's notices, the settings' "Back to widget") are in French too when your browser prefers French.
- A gallery of one file reads "1 file", not "1 files". In French, zero takes the singular too ("0 fichier").
- The page shown when a pinned version's address is opened outside Grist now says such a version never gets a fix, and which address to use instead.
- Updated libraries (icons, styles, the build): no change in how it works.

## 0.2.4 (2026-12-11)

- Updated libraries (icons, styles, the build): no change in how it works.

## 0.2.3 (2026-11-28)

- Built with the latest version of grist-widget-sdk: nothing changes on screen.

## 0.2.2 (2026-11-21)

- No more linking alert ("Widget linking") in a section that follows no other, or that no section follows: the widget works either way.

## 0.2.1 (2026-11-21)

- The widget loads again: Grist started serving its plugin script as a development build that this widget's security policy refuses, which left every copy on "The Grist plugin did not load". The widget now ships its own copy of Grist's plugin script, a fixed version without that problem, and runs no script from anywhere else.

## 0.2.0 (2026-11-16)

- "Report a problem": when a change fails to save, or if the widget ever stops working, a link opens this widget's bug form, filled in with its name and version. Nothing is sent from your document: you write what you choose.
- If the widget stops working, it says so, with a button to reload it, instead of showing an empty panel.

## 0.1.1 (2026-11-15)

- The widget's page carries a Content Security Policy: only its own code and Grist's plugin API run in it, which keeps a document's content from running anything there.

## 0.1.0 (2026-11-14)

First release. The selected row's files shown large, images and PDFs in the widget; or every row's files in a gallery.
