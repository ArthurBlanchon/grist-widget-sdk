---
"@grist-widgets/kanban-board": patch
"@grist-widgets/gantt": patch
"@grist-widgets/chart-builder": patch
"create-grist-widget": patch
---

The Kanban board, the Gantt chart and the Chart builder have an "Image" button: it saves what the widget shows as a 16:9 image (PNG) made for one slide, with a title and the day, and copies it, ready to paste in a presentation. The board gives its open columns with their counts and first cards, the Gantt the days in view, the chart its series and legend; what one slide can't hold is counted ("+ 12 more"), never cut. A new widget's components hold `SlideButton` and `SlideMore` in `components/grist/slide`; a widget made earlier gets them with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, and has nothing else to do.
