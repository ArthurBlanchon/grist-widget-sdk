---
"create-grist-widget": minor
---

A widget's lint refuses a cell converted by hand (`grist/no-hand-parsing`): `Number(row.Price)`, `new Date(row.Due)`, `new Date(seconds * 1000)`, `cell[0] === "L"`. The SDK has read the cell already, and `Number(null)` turns an amount that is hidden or in error into 0.
