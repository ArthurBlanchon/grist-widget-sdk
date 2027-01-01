---
"@grist-widgets/gantt": patch
"@grist-widgets/kanban-board": patch
"create-grist-widget": patch
---

A reference shows what its column shows in Grist, written as that column writes it: a group named by a referenced date or amount reads as in the grid. The Gantt chart's and the Kanban board's settings have a new section, "References", with a line per Reference column: "As in Grist" until another column of the referenced table is chosen, for this widget alone. A new widget has the section from the template. Existing widgets can take it with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, then `refs: shownRefs()` in their `defineSettings()`; nothing else changes.
