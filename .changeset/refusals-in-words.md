---
"grist-widget-sdk": patch
---

The SDK's alerts say why in the widget's language, English or French: a write that Grist refused, a value that its column shouldn't hold. `error.message` and `cellIssues` don't change. `uploadAttachment()` says so when the widget's own Content Security Policy refused the upload, and what to declare, instead of blaming Grist's CORS settings. A visitor trying a copy of a document can upload a file before any other change: Grist refused it until their copy existed.
