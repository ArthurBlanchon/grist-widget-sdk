---
"grist-widget-sdk": minor
---

A widget no longer writes to the row before when no row is selected. Linked to a list of clients, a widget that shows one row was told by Grist that a client without a row leaves none (`mode: "new-row"`), and `w.record` stayed the previous client's row: the widget went on showing it, and `updateRecord(patch)` wrote to it. Now `w.record` and `w.mappedRecord` are `null` on Grist's empty line and when the section has no row to show, a summary table's included, and `updateRecord(patch)` without a row id refuses. A row whose cells arrive once the cursor has left it is no longer taken for the selected one. A widget that shows something while `record` is null has nothing to change; one that read `record` on the empty line has to keep the row itself.
