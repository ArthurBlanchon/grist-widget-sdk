---
"create-grist-widget": patch
---

A new widget's components now hold a search and a filter of the person's own, kept in their browser: `useRowFind`, `<SearchAndFilter>` and `<FilterBar>` in `components/grist/find`. A widget made earlier gets them with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`. The Kanban board uses them, and behaves as before.
