---
"@grist-widgets/kanban-board": patch
"@grist-widgets/record-editor": patch
"@grist-widgets/bulk-editor": patch
"create-grist-widget": patch
---

A choice added to a column in Grist, or a row added to the table a reference points to, shows as soon as the person comes back to the widget: on the Kanban board, the new column is there without a reload. A widget made with `create-grist-widget` gets it with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, and has nothing else to change.
