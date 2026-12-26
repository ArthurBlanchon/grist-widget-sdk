---
"grist-widget-sdk": patch
---

`gristErrorText()` says in the widget's language, in English or French, four more reasons why a write failed: the person may only read the document, someone changed the cell meanwhile, the row is gone, the access rules hide the cell. The alert about unexpected values does too for the value itself. `error.message` and `cellIssues` don't change.
