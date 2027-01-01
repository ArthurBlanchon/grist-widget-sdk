# Changelog

What changed in each version, for the people using the widget. Newest first.

## 0.20.0 (2027-01-01)

No changes in this release.

## 0.19.1 (2026-12-28)

No changes in this release.

## 0.19.0 (2026-12-28)

### Patch Changes

- 8636913: A document set to US dollars in another country's language, French for example, shows its amounts in dollars, as Grist does. A widget wrote them in euros, and a form refused "5 $".

## 0.18.0 (2026-12-27)

### Patch Changes

- d75f818: A placeholder is written as the table shows its cell: `€1,234.50`, `02/02/2026`, Yes or No for a toggle. Look at your saved templates: "{{Amount}} EUR" now gives "€1,234.50 EUR", so take "EUR" out. A column without a format gives `1234.5` and `2026-02-02`: choose its format in Grist.
- d75f818: A placeholder for a column that the section doesn't show is filled in: it was left blank, without a word. The widget also says when the table can't be read, and that a column it doesn't find may be one hidden from you.
- d75f818: The document shown before you write a template lists "Created by" and "Created at" too, and the other columns that Grist fills in by itself. A template that you saved doesn't change.
- 0f4ac2a: The widget takes your Grist's colours, font and corners, and your organisation's style (from Grist 1.7.22), with no white page first. With a mouse, it is as compact as Grist's panels. A document can have its own theme for this site's widgets: paste it under "Theme", in the Kanban board's settings for example.
- d75f818: When Grist refuses a change, the reason is in your language: a read-only document, a hidden cell, a cell changed meanwhile, a row that is gone. It no longer pushes the widget's bottom out of view.
- d75f818: Everyone sees the table's columns in the order of a new view of the table. Someone from whom the access rules hide something could see another.

## 0.4.2 (2026-12-25)

- Its parts are 4 px further apart, the spacing every widget of the catalog now has. Nothing else changes on screen.
- In a formula's dictionary, a record reads as in Grist (`People[2]`).

## 0.4.1 (2026-12-23)

- A date and time reads with its time, on its column's clock. A meeting on November 30 at 9:30 PM in New York was written 12/1/2026: the wrong day, and no time. A template that wrote the time in a column of its own beside it may now show it twice.
- A formula's error reads as in Grist (`#DIV/0!`) instead of as code, and a formula that gives a record reads `People[2]`.
- An older version's own address now opens the newest one, at `v0`: the site no longer serves the versions it replaced, nor their faults. A document set to `v0` or `latest` sees no difference. To stay on one version, host a copy: https://gristwidgets.com/docs/use/organisations/.

## 0.4.0 (2026-12-23)

- Security: a document no longer loads anything from the web, and a link in it is text, on screen and in the PDF. A template could send the row's cells to another site through such an address. If you pinned an earlier version, move to this one or to `v0`.
- A formula (`<math>`) is text too, without its layout, which changes how it reads: a fraction ½ reads 12, and 10² reads 102. Write `1/2` and `10<sup>2</sup>` instead. In a drawing, a link inside an SVG `<text>` loses its words: take the link's tags out.
- An image from the web is no longer shown, and the widget says so. To put your logo back, edit the template, place the cursor and choose "Add an image" (100 KB at most): the image is kept in the template. A logo repeated on each row goes once in the `<style>`, as a class's `content: url(…)`, not in the `{{#rows}}` section, where each row would hold its own copy.

## 0.3.2 (2026-12-23)

- About 113 KB less to download when the widget opens: the copy of Grist's own code it ships is lighter. Nothing changes in how it works.

## 0.3.1 (2026-12-22)

- Nothing changes in how it works. The code that writes a cell as text (a number or a date as your language writes them) now comes from the SDK the widget is built with.

## 0.3.0 (2026-12-22)

- The messages around the widget (alerts, the column mapping's notices, the settings' "Back to widget") are in French too when your browser prefers French.
- The page shown when a pinned version's address is opened outside Grist now says such a version never gets a fix, and which address to use instead.
- Updated libraries (icons, styles, the build): no change in how it works.

## 0.2.5 (2026-12-11)

- Updated libraries (icons, styles, the build): no change in how it works.

## 0.2.4 (2026-11-28)

- Built with the latest version of grist-widget-sdk: nothing changes on screen.

## 0.2.3 (2026-11-26)

- A list whose first choice is "L" (a size, say) keeps it in the document: `L, XL` was filled in as `XL`.

## 0.2.2 (2026-11-21)

- No more linking alert ("Widget linking") in a section that follows no other, or that no section follows: the widget works either way.

## 0.2.1 (2026-11-21)

- The widget loads again: Grist started serving its plugin script as a development build that this widget's security policy refuses, which left every copy on "The Grist plugin did not load". The widget now ships its own copy of Grist's plugin script, a fixed version without that problem, and runs no script from anywhere else.

## 0.2.0 (2026-11-16)

- "Report a problem": when a change fails to save, or if the widget ever stops working, a link opens this widget's bug form, filled in with its name and version. Nothing is sent from your document: you write what you choose.
- If the widget stops working, it says so, with a button to reload it, instead of showing an empty panel.

## 0.1.1 (2026-11-15)

- The widget's page carries a Content Security Policy: only its own code and Grist's plugin API run in it, which keeps a document's content from running anything there.
- Its options now carry their version, so a later version can change how it keeps them without losing yours.

## 0.1.0 (2026-11-14)

First release. One document per row from an HTML template with the columns as placeholders, or one for all rows; print it or save it as PDF.
