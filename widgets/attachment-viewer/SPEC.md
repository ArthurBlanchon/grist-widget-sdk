---
slug: attachment-viewer
title: Attachment viewer
category: documents
status: beta
access: full
csp: connect-src grist; object-src blob:
bundle-kb: 135
---

# Attachment viewer

## Job

People who keep files in Grist (photos of a site, scanned invoices,
contracts) see them large, not as the attachment cell's small thumbnails.
In viewer mode, it shows the selected row's files one at a time: images
and PDFs in the widget, other files as a download. In gallery mode, it
shows the files of every row in a grid; a file opens in the viewer and
selects its row.

## Columns

| Column | Type | Required | Use |
| --- | --- | --- | --- |
| Files | Attachments | yes | the files shown |
| Caption | Any | no | a row's caption in the gallery |

## Access

`full`: a file's bytes are read from Grist's REST API with a short-lived
access token, which Grist gives only to a widget with full access. It
also saves the mode it opens on in the widget's options. It
writes nothing to the document.

## Acceptance criteria

- **AC-1** Given a selected row with files, its first file is shown large;
  an image with its file name as its text alternative.
- **AC-2** Given a PDF, it is shown in a frame; given another type of file,
  or a widget saved in the document, whose frame shows no PDF, the widget
  offers to download it.
- **AC-3** Given several files, the previous and next buttons and the arrow
  keys move through them, and the widget says which one of how many is
  shown.
- **AC-4** Given another selected row, its files are shown, from the first.
- **AC-5** Given gallery mode, every row's files are shown in a grid, the
  first 60, and the widget says how many there are in all.
- **AC-6** Given a file in the gallery, clicking it selects its row and
  shows that file in viewer mode.
- **AC-7** Given the mode set in the widget's settings, the widget opens on
  it (the viewer when none is set). Its Viewer and Gallery buttons, and a
  file opened from the gallery, change the view for now, for that person
  only.
- **AC-8** Given a file that cannot be fetched, the widget says so in its
  place; the other files are still shown.
- **AC-9** Given a row without files, or no selected row, the widget says
  so; given files hidden by the access rules or a formula's error, it says
  that instead, in the gallery too. Given several rows selected at once, by
  a click on a chart's bar, the viewer shows the first.
- **AC-10** Given a browser that prefers French, the widget's text is in
  French.
  (no test: copy, and the language is picked once for every widget, a
  French dictionary missing a key failing the typecheck; proof:
  `packages/core/tests/app/messages.test.tsx` and
  `widgets/_shared/i18n.test.ts`)
- **AC-11** Given a file name or a caption that is HTML, it is shown as
  text.

## Standard criteria

The same in every catalog widget ([ADR 0018](../../docs/decisions/0018-standard-criteria.md)).

- **AC-volume** Given 5,000 rows, the widget renders them with at most 3,000 DOM nodes.
- **AC-keyboard** Tab reaches the widget's controls without getting stuck, and the page passes axe after it.
- **AC-narrow** The widget fits a 320 px side panel and a 1,280 px page, without scrolling sideways.
- **AC-readonly** On a document open read-only, the widget shows its data, and if it writes, it says why it can't.

## Out of scope

- Adding or removing files: the File uploader does it.
- Editing images, annotating PDFs.
- Thumbnails made by the server: Grist's API has none, so the gallery
  fetches each file, and stops at 60.

## Demo data

Site visits: about fifteen rows with a place as caption and one to three
photos each, one PDF report among them.
