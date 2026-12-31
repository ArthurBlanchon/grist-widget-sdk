---
"@grist-widgets/kanban-board": patch
"@grist-widgets/gantt": patch
"create-grist-widget": patch
---

Filters on dates, and on what is empty. "Filter by" now offers the date columns: keep the rows before today, of today, of this week, of this month or after today, or from a day to a day, leaving either end open. A filter on a choice or a reference offers "(empty)" when a row has no value. A widget made with `create-grist-widget` gets both with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, and has nothing else to change.
