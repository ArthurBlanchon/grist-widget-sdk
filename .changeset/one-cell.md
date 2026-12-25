---
"grist-widget-sdk": patch
---

`readGristCell(raw, type)` says what a cell holds, whichever way Grist sent it, as one closed type: a value with its kind, or an empty, hidden, misfit, failed or pending cell, which has no value to mistake for data. A date is its day, `"2026-01-05"`. `gristCellText(cell, column)` writes a cell as Grist's own grid does.
