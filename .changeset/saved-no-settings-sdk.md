---
"grist-widget-sdk": patch
---

A widget with no settings that never calls `listColumns()` still has none once saved in the document or returned to its address: since 0.19.0, its options became `{}`, and Grist's sort and filter menu said that it was customized.
