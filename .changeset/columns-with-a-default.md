---
"grist-widget-sdk": minor
---

`listColumns()` gives every column a person can fill in: one whose default is `NOW()` or `user.Name` was left out, so a widget that looked it up found no type, no label and no choices. Columns that only record who made a row, and when, are written the same way in Grist, so they come too: a list that shouldn't offer them passes `{ excludeLoggingColumns: true }`.

The columns come in the order Grist gives them in a new view of the table, the same for everyone: someone from whom the access rules hide something could get another. `shows` has the type and the settings of the column that a reference shows.
