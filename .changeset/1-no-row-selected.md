---
"grist-widget-sdk": minor
---

A widget no longer shows, nor writes to, the previous row when no row is selected. Linked to a list of clients, it kept the last client's row after a click on one who has no row yet, and `updateRecord(patch)` wrote to it. Now `w.record` and `w.mappedRecord` are `null` there, and whenever the section has no row to show (a summary table's too), and `updateRecord(patch)` without a row id refuses.

A widget that shows something while `record` is null has nothing to change. One that read `record` on Grist's empty line has to keep the row itself.
