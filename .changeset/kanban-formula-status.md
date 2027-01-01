---
"@grist-widgets/kanban-board": patch
"create-grist-widget": patch
---

The Kanban board keeps the columns of a Status column that a formula fills: the "One column per" menu always offers the mapped Status, so a board made before the menu opens as it did. In a widget made from the template, `useColumnPick` always offers the column its setting's `mapped` names.
