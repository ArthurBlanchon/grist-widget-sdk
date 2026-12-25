---
"grist-widget-sdk": patch
---

A widget saved in the document reads typed text in the document's locale and currency too. Grist gives such a widget no address, where they are otherwise written: `listColumns()` now reads them with the columns. There, `w.readOnly` also becomes `true` at the first write or upload Grist refuses, with the alert that says the document is open read-only.

A visitor trying a copy of a document can upload a file before any other change: Grist refused it until their copy existed.
