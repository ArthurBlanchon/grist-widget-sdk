---
"grist-widget-sdk": patch
---

`listColumns()` gives a table's columns in the order Grist puts them in a new view of the table. A column inserted between two others came last, and someone from whom the access rules hide something could get another order than the owner, once a column had been removed.

The emulator now gives a column's description where its `colRef` puts it, as Grist does. In a test whose columns have a `colRef` and no `parentPos`, `listColumns()` may answer in another order: give them a `parentPos`.
