---
"@grist-widgets/chart-builder": minor
"create-grist-widget": patch
---

Chart builder: "Group X" now starts with a menu that splits the chart into small charts, one for each value of a column, side by side with the same scale and one legend; its second menu is the horizontal axis. For a widget made with `create-grist-widget`: `ChartView` takes a `domain` and `legend={false}`, and `series` exports `sharedDomain`.
