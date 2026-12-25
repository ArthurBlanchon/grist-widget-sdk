---
"grist-widget-sdk": patch
---

In a widget that reads its rows as cells, `w.records` is a new array each time Grist sends the section's rows, even when the column that changed isn't mapped: an effect on it can read the table again.
