---
"@grist-widgets/gantt": patch
"@grist-widgets/kanban-board": patch
"create-grist-widget": patch
---

The Gantt chart and the Kanban board word their two menus the same way: "Group by", then the two choices after it, separated by a stroke (the sections then the rows on the chart, the lanes then the columns on the board). On the Gantt chart, the header's first button closes the list of rows, leaving the groups' names on the timeline, and a bar under the mouse shows that it opens. In a widget made from the template, `<ColumnPicks>` groups such menus, `<Lead>` puts a button before the header's title and `SideButton` is that button; an existing widget has nothing to do.
