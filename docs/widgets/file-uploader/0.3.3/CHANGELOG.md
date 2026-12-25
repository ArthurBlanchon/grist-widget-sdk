# Changelog

What changed in each version, for the people using the widget. Newest first.

## 0.3.3 (2026-12-25)

- Nothing changes on screen.

## 0.3.2 (2026-12-23)

- Nothing changes on screen.
- An older version's own address now opens the newest one, at `v0`: the site no longer serves the versions it replaced, nor their faults. A document set to `v0` or `latest` sees no difference. To stay on one version, host a copy: https://gristwidgets.com/docs/use/organisations/.

## 0.3.1 (2026-12-23)

- About 113 KB less to download when the widget opens: the copy of Grist's own code it ships is lighter. Nothing changes in how it works.

## 0.3.0 (2026-12-22)

- The messages around the widget (alerts, the column mapping's notices, the settings' "Back to widget") are in French too when your browser prefers French.
- While files upload, the message reads "Uploading 1 file…" or "Uploading 3 files…", not "file(s)".
- The page shown when a pinned version's address is opened outside Grist now says such a version never gets a fix, and which address to use instead.
- Updated libraries (icons, styles, the build): no change in how it works.

## 0.2.4 (2026-12-11)

- Updated libraries (icons, styles, the build): no change in how it works.

## 0.2.3 (2026-11-28)

- Built with the latest version of grist-widget-sdk: nothing changes on screen.

## 0.2.2 (2026-11-21)

- The alert shown while its section follows no other now says where to link it: SELECT BY, in the widget's panel, Data.

## 0.2.1 (2026-11-21)

- The widget loads again: Grist started serving its plugin script as a development build that this widget's security policy refuses, which left every copy on "The Grist plugin did not load". The widget now ships its own copy of Grist's plugin script, a fixed version without that problem, and runs no script from anywhere else.

## 0.2.0 (2026-11-16)

- "Report a problem": when a change fails to save, or if the widget ever stops working, a link opens this widget's bug form, filled in with its name and version. Nothing is sent from your document: you write what you choose.
- If the widget stops working, it says so, with a button to reload it, instead of showing an empty panel.

## 0.1.1 (2026-11-15)

- The widget's page carries a Content Security Policy: only its own code and Grist's plugin API run in it, which keeps a document's content from running anything there.

## 0.1.0 (2026-11-14)

First release. Drop files onto the selected row's attachments, within the types and size its owner allows.
