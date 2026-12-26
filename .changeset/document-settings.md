---
"grist-widget-sdk": minor
---

`gristDocumentSettings()` gives the document's language, currency and time zone, for a widget that writes its own numbers and days: today is the document's day, not the browser's. `w.recordChosen` says whether `record` is the row someone chose in the section this one follows, and `fetchRows(null, { includeColumns: "normal" })` reads the section's rows with the columns it doesn't show.
