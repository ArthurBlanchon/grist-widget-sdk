---
"grist-widget-sdk": patch
---

A widget can write, and read, numbers and days as the document does. `gristDocumentSettings()` gives its language, currency and time zone: today is the document's day, not the browser's. `parseGristInput(column, text)` reads what a person types as Grist itself reads it: `"1,234"` is 1234 in an English document and 1.234 in a French one. `gristInputText(column, value)` gives the text to put in the box, which reads back as the same value.

`w.recordChosen` says whether `record` is the row someone chose in the section this one follows, and `fetchRows(null, { includeColumns: "normal" })` reads the section's rows with the columns it doesn't show.
