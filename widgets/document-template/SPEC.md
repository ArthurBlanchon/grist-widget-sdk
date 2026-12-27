---
slug: document-template
title: Document template
category: documents
status: beta
access: full
bundle-kb: 150
---

# Document template

## Job

People who produce documents from their data (a quote, a certificate, a
letter, a delivery note) write an HTML template once, with the table's
columns as placeholders, and get the selected row's document, ready to
print or save as PDF. In list mode, a repeated section makes one document
of all the section's rows: a report, a price list.

Grist has no printing beyond its own views; its official gallery has
fixed invoice and label widgets. This one takes any layout.

## Columns

None to map: the template names the table's columns, `{{ColumnId}}`, those
the section doesn't show included.

## Template

- `{{Name}}` is the cell of column `Name`, as the table shows it: a number
  or a date in its column's format (€1,234.50, 02/03/2026); a toggle as Yes
  or No; a list as its items separated by commas; `CENSORED` for a cell the
  access rules hide.
  An amount brings its own currency, and `{{Amount}} EUR` says
  "€1,234.50 EUR": take "EUR" out of a template written when the widget gave
  the bare number.
- `{{#rows}} … {{/rows}}` repeats its content for each of the section's
  rows, in their order. Inside it, `{{Name}}` is that row's cell.
- Anything else is HTML and CSS, kept as written, but for what reaches
  outside the document. Scripts never run.

## Nothing leaves the document

An address in a template could hold the row's cells, so the document loads
nothing from the web and opens nothing:

- An image is in the template itself, where "Add an image" puts it. One
  repeated for each row goes once in the `<style>`, as a class's
  `content: url(…)`, not in the `{{#rows}}` section (a background isn't
  printed).
- A link is text, on screen and in the saved PDF, and so is a formula
  (`<math>`), where any element can be a link.
- What the reader asks of the browser itself stays possible: "Open image in
  new tab" on an image that isn't shown.

## Access

`full`: the table's rows, columns and formats are read from the document
itself, which Grist gives only to a widget with full access. It writes nothing to the document.

## Acceptance criteria

- **AC-1** Given a template and a selected row, each `{{Column}}` shows
  that row's cell, as the table shows it, a column that the section doesn't
  show included.
- **AC-2** Given a cell holding HTML, the document shows it as text.
- **AC-3** Given a template with a script, the document is shown where
  scripts don't run.
- **AC-4** Given a placeholder that names no column, or one hidden from the
  person, it stays visible, the widget says it is one or the other, and the
  editor lists the columns there are.
- **AC-5** Given the editor, a changed template is previewed, and saved in
  the widget's options with Save.
- **AC-6** Given Print, the document alone is printed (or saved as PDF by
  the browser).
- **AC-7** Given a `{{#rows}}` section, it repeats for each of the
  section's rows, in order.
- **AC-8** Given no template yet, a default one shows every column of the
  row as a table.
- **AC-9** Given no selected row and a template without a `{{#rows}}`
  section, the widget says so.
- **AC-10** Given a browser that prefers French, the widget's text is in
  French.
- **AC-11** Given a template that names an address on the web (an image, a
  style, a link, a tag that prepares a connection), nothing is requested
  from it, on its own or on a click.
- **AC-12** Given an image file, Add an image puts it in the template, up
  to 100 KB; a larger one, or another file, is refused, saying why.
- **AC-13** Given a document that points to images or fonts on the web, the
  widget says they aren't loaded, and why.
- **AC-14** Given a table that can't be read, the widget says so, and keeps
  the last document it read.

## Standard criteria

The same in every catalog widget ([ADR 0018](../../docs/decisions/0018-standard-criteria.md)).

- **AC-volume** Given 5,000 rows, the widget renders them with at most 3,000 DOM nodes.
- **AC-keyboard** Tab reaches the widget's controls without getting stuck, and the page passes axe after it.
- **AC-narrow** The widget fits a 320 px side panel and a 1,280 px page, without scrolling sideways.
- **AC-readonly** On a document open read-only, the widget shows its data, and if it writes, it says why it can't.

## Out of scope

- Logic in templates (conditions, loops other than the rows): a formula
  column computes it.
- Saving the PDF as an attachment: printing to PDF covers it for now.
- DOCX templates: a later widget.
- Images from the web, a column of addresses included: see "Nothing leaves
  the document".

## Demo data

Quotes: about ten quotes with a client, a date, an amount and a status,
and a template that lays one out as a letter.
