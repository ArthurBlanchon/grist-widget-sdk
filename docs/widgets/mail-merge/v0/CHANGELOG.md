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

- d75f818: "Open the next one" opens the e-mail of the person it names. It opened the next person's, and marked the one it named as sent: if you used it, look for people marked as sent whose e-mail was never opened.
- d75f818: A placeholder is written as the table shows its cell: `€1,200.50`, `02/02/2026`, Yes or No for a toggle. Look at your saved templates: "{{Fee}} EUR" now gives "€1,200.50 EUR", so take "EUR" out. A column without a format gives `1200.5` and `2026-02-02`: choose its format in Grist.
- d75f818: The widget warns you before an e-mail leaves with a hidden cell or an error in it. A "Sent" that the access rules hide from you, or that someone else has just written, is never written over: the widget says that you can't see it, or that a colleague opened the same e-mail.
- d75f818: Where e-mails open (your mail app, Gmail, Outlook) is chosen in the widget's settings (the gear). "Save the template" saves the subject and the message only.
- 0f4ac2a: The widget takes your Grist's colours, font and corners, and your organisation's style (from Grist 1.7.22), with no white page first. With a mouse, it is as compact as Grist's panels. A document can have its own theme for this site's widgets: paste it under "Theme", in the Kanban board's settings for example.
- d75f818: The widget's settings open from its gear too. Each can go back to its default, says why it refuses a value, and keeps what you type when you click elsewhere. They end with "Report a problem".
- d75f818: When Grist refuses a change, the reason is in your language: a read-only document, a hidden cell, a cell changed meanwhile, a row that is gone. It no longer pushes the widget's bottom out of view.
- 2d069f7: The columns that Grist fills in by itself, such as "Created by", are no longer left out, and everyone sees the columns in the order of a new view of the table.
- 2d069f7: A very long text in a link or an e-mail address no longer freezes the widget.

## 0.4.4 (2026-12-25)

- A cell the document's access rules hide from you is written `CENSORED`, as Grist's cell shows it, where it was written `C`.
- A formula's dictionary, a set and a duration are written as Grist shows them: a letter no longer comes before them (`O, …`, `U, …`), and a record in a dictionary reads `People[2]`.
- Nothing else changes on screen.

## 0.4.3 (2026-12-23)

- Fast on a large table: with 5,000 rows, each key typed in the template froze the widget for half a second, and each change in the document for a second and a half. Neither is felt now.
- A date and time reads with its time, on its column's clock: November 30 at 9:30 PM in New York was written 12/1/2026.
- A date that a formula gives reads as a date: it was written `d, 1,796,083,200`. A formula's error reads as in Grist (`#DIV/0!`), and a record as `People[2]`.
- An older version's own address now opens the newest one, at `v0`: the site no longer serves the versions it replaced, nor their faults. A document set to `v0` or `latest` sees no difference. To stay on one version, host a copy: https://gristwidgets.com/docs/use/organisations/.

## 0.4.2 (2026-12-23)

- About 113 KB less to download when the widget opens: the copy of Grist's own code it ships is lighter. Nothing changes in how it works.

## 0.4.1 (2026-12-22)

- Nothing changes in how it works. The code that writes a cell as text (a number or a date as your language writes them) now comes from the SDK the widget is built with.

## 0.4.0 (2026-12-22)

- The messages around the widget (alerts, the column mapping's notices, the settings' "Back to widget") are in French too when your browser prefers French.
- With a single address, the heading reads "1 of the 12 rows this section shows has an address". The heading's counts and the count of rows not shown are written the way your language writes numbers ("1,000", "1 000").
- The page shown when a pinned version's address is opened outside Grist now says such a version never gets a fix, and which address to use instead.
- Updated libraries (icons, styles, the build): no change in how it works.

## 0.3.5 (2026-12-11)

- Updated libraries (icons, styles, the build): no change in how it works.

## 0.3.4 (2026-11-28)

- Built with the latest version of grist-widget-sdk: nothing changes on screen.

## 0.3.3 (2026-11-26)

- A list whose first choice is "L" (a size, say) keeps it in the e-mail: `L, M` was written as `M`.

## 0.3.2 (2026-11-21)

- No more linking alert ("Widget linking") in a section that follows no other, or that no section follows: the widget works either way.

## 0.3.1 (2026-11-21)

- The widget loads again: Grist started serving its plugin script as a development build that this widget's security policy refuses, which left every copy on "The Grist plugin did not load". The widget now ships its own copy of Grist's plugin script, a fixed version without that problem, and runs no script from anywhere else.

## 0.3.0 (2026-11-16)

- "Report a problem": when a change fails to save, or if the widget ever stops working, a link opens this widget's bug form, filled in with its name and version. Nothing is sent from your document: you write what you choose.
- If the widget stops working, it says so, with a button to reload it, instead of showing an empty panel.

## 0.2.0 (2026-11-16)

- A section of many rows lists them 100 at a time, with a button for the next ones: the widget stays quick with thousands of rows. Open the next one still goes through all of them.

## 0.1.2 (2026-11-15)

- Placeholders for columns you haven't mapped (`{{Name}}`, say) are filled. Grist sends a mapped widget only its mapped columns, so they came out empty; the widget now reads the table itself, a reference as the text its column shows. The e-mails can be opened once the table is read, and a failed read is shown.

## 0.1.1 (2026-11-15)

- The widget's page carries a Content Security Policy: only its own code and Grist's plugin API run in it, which keeps a document's content from running anything there.
- Its options now carry their version, so a later version can change how it keeps them without losing yours.

## 0.1.0 (2026-11-15)

First release. A personal e-mail for each row the section shows, opened ready to send in the person's own mail app, Gmail or Outlook: no provider, no key.
