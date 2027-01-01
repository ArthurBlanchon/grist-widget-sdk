---
"@grist-widgets/kanban-board": patch
"@grist-widgets/gantt": patch
"@grist-widgets/record-editor": patch
"create-grist-widget": patch
---

A Reference List column is edited in a row's form, on the Kanban board, the Gantt chart and the Record editor: each row it points to is named as the column shows it, with a button that takes it out, and a list of the table's other rows adds one. Until now it was shown as text. In a Choice List field, a chosen choice is filled and ticked, so it no longer looks like the others. Nothing to do in a document. A widget made with `create-grist-widget` gets it with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`; one that gives `FieldControl` its `labels` may add `add` and `remove` to name the list and its buttons.
