---
"@grist-widgets/gantt": patch
"create-grist-widget": patch
---

The search and the filters are the page's own. A widget made with `create-grist-widget` has them in its header without a line in its heart, which is given `rows` (what they let through), `all` and `filtering`; the header says "3 of 12", and an empty page "Nothing matches". The template's list adds a row with the header's "New row" button. An existing widget that takes the components again (`pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`) and already calls `useRowFind` in its heart removes that call, its `<SearchAndFilter>` and its `<FilterBar>`, or passes `find={false}` to `<WidgetFrame>` to keep its own. The Gantt chart behaves as before.
