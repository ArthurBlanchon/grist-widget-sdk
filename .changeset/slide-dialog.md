---
"@grist-widgets/kanban-board": patch
"@grist-widgets/gantt": patch
"@grist-widgets/chart-builder": patch
"create-grist-widget": patch
---

The "Image" button of the Kanban board, the Gantt chart and the Chart builder is now a camera icon that opens a dialog: it shows the slide's image as it will be saved, lets you change its title, the line beside it and whether the date shows, then download it or copy it. The Gantt chart's dialog also chooses where the tasks' names go (beside the rows, after the bars or in the bars) and whether each bar shows its first and last day. A new widget's `SlideButton` (`components/grist/slide`) does the same; a widget made earlier gets it with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, and has nothing else to do.
