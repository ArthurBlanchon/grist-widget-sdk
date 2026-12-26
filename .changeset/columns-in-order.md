---
"@grist-widgets/document-template": patch
"@grist-widgets/duplicate-finder": patch
"@grist-widgets/gantt": patch
"@grist-widgets/kanban-board": patch
"@grist-widgets/mail-merge": patch
"@grist-widgets/record-editor": patch
"@grist-widgets/schema-viewer": patch
---

The widget lists the table's columns in the order Grist puts them in a new view of the table, and everyone sees the same one. A column inserted between two others came last, and someone from whom the access rules hide something could see another order than the owner. The fields that you put in order in the settings, and a template that you saved, stay as they are.
