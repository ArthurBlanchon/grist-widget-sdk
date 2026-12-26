---
"grist-widget-sdk": patch
---

A mapped row copied into another, `w.addRecord({ ...row })`, keeps a text that its column doesn't take, "to be agreed" in an amount: it is written as Grist holds it, where the copy was refused. So is the cell of such a row, or of one that `fetchRows(tableId)` gives. A hidden cell or an error is still refused.
