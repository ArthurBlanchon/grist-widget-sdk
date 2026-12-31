---
"@grist-widgets/kanban-board": patch
"@grist-widgets/gantt": patch
"create-grist-widget": patch
---

The image for a slide now shows everything in the slide's width, drawn smaller when it takes it. The Gantt chart's covers all the days of its tasks, not only those in view, and holds more rows. The Kanban board's holds every open column. A new widget's `SlideScale` (`components/grist/slide`) does it for any content; a widget made earlier gets it with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, and has nothing else to do.
