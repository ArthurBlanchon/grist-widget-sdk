---
"@grist-widgets/kanban-board": patch
"@grist-widgets/gantt": patch
"@grist-widgets/chart-builder": patch
"create-grist-widget": patch
---

The image dialog of the Kanban board, the Gantt chart and the Chart builder now shows the slide itself, to scale: a change of its title or of a setting shows at once, and the image is made only when you download or copy it. A new switch adds a legend of the colours: the statuses of the Gantt chart's bars, and the Color choices of the Kanban board's cards. A new widget's `SlideButton` (`components/grist/slide`) does the same, with `SlideLegend` for the legend; a widget made earlier gets them with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, and has nothing else to do.
