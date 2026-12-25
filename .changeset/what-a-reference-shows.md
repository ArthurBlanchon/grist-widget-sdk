---
"grist-widget-sdk": patch
---

`listColumns()` says in `shows` the type and settings of the column that a reference shows, so `gristCellText(cell, column)` writes a date or an amount seen through a reference as Grist does.
