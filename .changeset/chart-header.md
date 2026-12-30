---
"@grist-widgets/chart-builder": patch
"@grist-widgets/gantt": patch
"@grist-widgets/kanban-board": patch
"create-grist-widget": patch
---

The widgets share one header. The chart has the same as the Gantt chart and the Kanban board: its title on the left, the Image button and the settings on the right, no longer over the chart's bottom right corner. The Gantt chart and the board have a "New task" and a "New card" button there: it opens the row's form on a new row, the card's in the first open column. The board's "Add column" is after its last column. A new widget's components hold `WidgetHeader` and `NewButton` in `components/grist/shell`, and `<WidgetFrame newRow="New order">` draws the button. Nothing to do in an existing widget.
