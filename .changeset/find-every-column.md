---
"@grist-widgets/gantt": patch
"@grist-widgets/kanban-board": patch
"create-grist-widget": patch
---

The search and "Filter by" of the Gantt chart and of the Kanban board take every column of your table, not only those mapped to the widget: you can filter a chart by who a task is assigned to without mapping that column. In a widget made from the template that maps its columns, `<WidgetFrame>` does the same; an existing widget has nothing to do.
