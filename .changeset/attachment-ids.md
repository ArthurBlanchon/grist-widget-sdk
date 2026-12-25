---
"grist-widget-sdk": minor
"create-grist-widget": patch
---

An attachment's id is a number everywhere, as its cell holds it: `uploadAttachment()` gives `{ ids, firstId }` as numbers (they were text), and `getAttachmentUrl()` and `fetchAttachmentBlob()` take one. An Attachments cell is then read and written like any list, `w.updateRecord({ Photos: [...Photos, firstId] })`, and the helpers that did it by hand are gone: `extractGristAttachmentId`, `extractGristAttachmentIdsFromCell`, `gristAttachmentCellValue`, `gristAttachmentCellValues`, `mergeGristAttachmentCellValue`. In place of `mergeGristAttachmentCellValue(row.Photos, [firstId])`, give the list; a `Number(firstId)` you wrote can go. `upgrade` lists each use, by file and line.
