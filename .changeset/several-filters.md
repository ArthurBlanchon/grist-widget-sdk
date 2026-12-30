---
"@grist-widgets/kanban-board": patch
"@grist-widgets/gantt": patch
"create-grist-widget": patch
---

Several filters at once, on more columns. "Filter by" now adds a filter each time, and each is removed with its cross; a card or a task is kept when it has one of the values pressed in every filter. Reference and Reference List columns can be filtered too, by the name of the rows they point at. A column with more than eight values opens a list to search, where several values are kept. A filter you had before is still there. A widget made with `create-grist-widget` gets this with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`; its own code changes only if it read `find.filter`, now the list `find.filters`.
