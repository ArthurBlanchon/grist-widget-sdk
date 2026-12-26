---
"grist-widget-sdk": patch
---

`listColumns()` gives a table's columns in the order Grist puts them in a new view of the table. Someone from whom the access rules hide something could get another order than the owner, once a column had been removed. That order isn't always the page's: a column inserted between two others on a page often still comes last, as Grist gives it the place of the page's field.

The emulator now gives a column's description where its `colRef` puts it, as Grist does. In a test whose columns have a `colRef` and no `parentPos`, `listColumns()` may answer in another order: give them a `parentPos`.
