---
"@grist-widgets/chart-builder": patch
"create-grist-widget": patch
---

The chart has the same header as the Gantt chart and the Kanban board: its title on the left, the Image button and the settings on the right. They no longer lie over the chart's bottom right corner. A new widget's components hold that header as `WidgetHeader` in `components/grist/shell`, for a widget that doesn't use the frame; the frame draws it as before. Nothing to do in an existing widget.
