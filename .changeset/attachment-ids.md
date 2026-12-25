---
"grist-widget-sdk": minor
"create-grist-widget": patch
---

An attachment's id is a number everywhere, as its cell holds it: `uploadAttachment()` gives `{ ids, firstId }` as numbers (they were text), and `getAttachmentUrl()` and `fetchAttachmentBlob()` take one. A `Number(firstId)` you wrote can go.

The helpers that read and wrote an Attachments cell by hand are gone: `extractGristAttachmentId`, `extractGristAttachmentIdsFromCell`, `gristAttachmentCellValue`, `gristAttachmentCellValues`, `mergeGristAttachmentCellValue`, and the type `GristEncodedAttachmentList`. `upgrade` lists each use, by file and line:

- on a column declared `Attachments`, `w.mappedRecord` gives the list of its files' ids, and `w.updateRecord()` and `w.addRecord()` take one: `w.updateRecord(row.id, { Photos: [...(row.Photos ?? []), firstId] })` in place of `mergeGristAttachmentCellValue(row.Photos, [firstId])`;
- anywhere else (`w.getTable()`, `applyActions()`, `fetchRows(tableId)`), read a cell with `checkGristCell("Attachments", value)` and write `encodeGristCell("Attachments", ids)`: Grist stores a bare list as an error.
