---
"grist-widget-sdk": minor
---

`listColumns()` gives every column a person can fill in: one whose default is `NOW()` or `user.Name` was left out, so a widget that looked it up found no type, no label and no choices. Columns that only record who made a row, and when, are written the same way in Grist, so they come too: a list that shouldn't offer them passes `{ excludeLoggingColumns: true }`.
