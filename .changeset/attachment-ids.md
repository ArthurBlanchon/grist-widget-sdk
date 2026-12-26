---
"grist-widget-sdk": minor
"create-grist-widget": patch
---

An attachment's id is a number everywhere, as its cell holds it: `uploadAttachment()` gives `{ ids, firstId }` as numbers (they were text), and `getAttachmentUrl()` and `fetchAttachmentBlob()` take one. A `Number(firstId)` you wrote can go.

An Attachments cell holds the list of its files' ids, read and written as it is: `w.updateRecord(row.id, { Photos: [...(row.Photos ?? []), firstId] })` in place of `mergeGristAttachmentCellValue(row.Photos, [firstId])`. The helpers that did it by hand are gone: `extractGristAttachmentId`, `extractGristAttachmentIdsFromCell`, `gristAttachmentCellValue`, `gristAttachmentCellValues`, `mergeGristAttachmentCellValue`, and the type `GristEncodedAttachmentList`. `upgrade` lists each use, by file and line. In `applyActions()` alone, write `["L", ...ids]`: Grist stores a bare list as an error.
