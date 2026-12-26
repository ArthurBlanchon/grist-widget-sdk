---
"grist-widget-sdk": minor
---

`gristDocumentSettings()` gives the document's language, currency and time zone, for a widget that writes its own numbers and days: today is the document's day, not the browser's. `w.linked` says whether the section follows another one, and `fetchRows(null, { includeColumns: "normal" })` reads the section's rows with the columns it doesn't show.
