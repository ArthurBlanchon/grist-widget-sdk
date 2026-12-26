---
slug: mail-merge
title: Mail merge
category: documents
status: beta
access: full
bundle-kb: 131
---

# Mail merge

## Job

People who write to a list kept in Grist (members, customers,
applicants) write the e-mail once, with the table's columns as
placeholders, and get a personal e-mail for each row the section shows,
opened ready to send in their own mail app, Gmail or Outlook on the web.
Nothing goes through a provider and no key is needed: the person sends
each e-mail themselves. A Sent column, when mapped, logs which e-mails
were opened.

Grist sends no e-mail; its webhooks need a service and a key.

## Columns

| Column | Type | Required | Use |
| --- | --- | --- | --- |
| Email | Any | yes | the row's address; several, separated by commas or semicolons, all receive it |
| Sent | DateTime, Date or Bool | no | set when the row's e-mail is opened: the time, the day, or true |

The rows are the ones the section shows: its filters choose them. The
placeholders can name any column of the table the person can read (the
document's access rules apply), hidden from the section or not: Grist sends
a mapped widget only its mapped columns, so the widget reads the others from
the table. A reference shows the text of its column, as in the table.

## Template

`{{Name}}` is the cell of column `Name`, as the table shows it: a number
or a date in its column's format (€1,200.50, 01/03/2027), a toggle as Yes
or No, a list as its items separated by commas, `CENSORED` for a cell the
access rules hide, a formula's error as Grist shows it. Everything else is
sent as written, as plain text.

So an amount brings its own currency, and `{{Fee}} EUR` says
"€1,200.50 EUR": take "EUR" out of a template written when the widget gave
the bare number. The preview shows it before anything is sent.

## Access

`full`: the Sent column is written, and the placeholders' columns that
aren't mapped are read from the table itself, which both need full access.

## Size

About 128 KB of JavaScript (gzip). The settings' view, the
same in every widget, is about 10 KB: it draws and checks any kind of setting,
a form's fields among them, and reads a number typed as Grist does.

## Acceptance criteria

- **AC-1** Given a subject and a message with `{{Column}}` placeholders,
  each row's e-mail has that row's cells in them, as the table shows them
  (a link with its address), and the preview shows what is sent, to the character.
- **AC-2** Given a placeholder that names no column, or one hidden from the
  person, the widget says it is one or the other, and it is sent as written. Given one whose cell is hidden or an error, in
  the row previewed or the next one, the widget names it before the e-mail
  is opened.
- **AC-3** Given a row, Open opens its e-mail in the client the widget's
  settings name: a `mailto:` link, Gmail's or Outlook's compose page, with
  the address, subject and message encoded in the link.
- **AC-4** Given an address cell with several addresses, all receive the
  e-mail; a cell without a valid address has no Open, and is counted out.
- **AC-5** Given a value that tries to add a recipient or a header to the
  link (`?`, `&`, a line break), it stays inside the address or the text.
- **AC-6** Given Save, the subject and the message are saved in the widget's
  options and used from then on; the client is saved there by the settings.
- **AC-7** Given a mapped Sent column, opening a row's e-mail sets it:
  the time for a DateTime, the person's own day for a Date, true for a
  Bool. Opened again while the page stays open, it is not logged again,
  unless Grist refused the first time.
- **AC-8** Given Open the next one, the e-mail of the person it names is
  opened: the next row with an address and not yet opened or sent.
- **AC-9** Given an e-mail whose link is longer than some mail apps take,
  the widget warns.
- **AC-10** Given a browser that prefers French, the widget's text is in
  French.
  (no test: copy, and the language is picked once for every widget, a
  French dictionary missing a key failing the typecheck; proof:
  `packages/core/tests/app/messages.test.tsx` and
  `widgets/_shared/i18n.test.ts`)
- **AC-11** Given more than 100 rows, the list shows 100 at a time, with a
  button that shows the next ones; Open the next one goes through all of them.
- **AC-12** Given an address or a Sent cell that the access rules hide from
  the person, its row says so; a row whose Sent is hidden is never the next
  one, and opening it writes nothing.
- **AC-13** Given an e-mail that someone else opened a moment before, their
  log stays, and the widget says so.

## Standard criteria

The same in every catalog widget ([ADR 0018](../../docs/decisions/0018-standard-criteria.md)).

- **AC-volume** Given 5,000 rows, the widget renders them with at most 3,000 DOM nodes.
- **AC-keyboard** Tab reaches the widget's controls without getting stuck, and the page passes axe after it.
- **AC-narrow** The widget fits a 320 px side panel and a 1,280 px page, without scrolling sideways.
- **AC-readonly** On a document open read-only, the widget shows its data, and if it writes, it says why it can't.

## Out of scope

- Sending from the widget (a provider, a key): see wave 3.
- HTML e-mails and attachments: `mailto:` links carry plain text only.

## Demo data

Members: about fifteen people with a name, an e-mail, a membership
end date and a Sent column.
