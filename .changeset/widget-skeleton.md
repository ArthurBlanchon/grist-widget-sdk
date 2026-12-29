---
"@grist-widgets/kanban-board": patch
"@grist-widgets/gantt": patch
"@grist-widgets/chart-builder": patch
"create-grist-widget": patch
---

A widget waits with a skeleton, the grey shapes of what comes, instead of "Loading…" or a first draft of its content. The Kanban board no longer draws its cards twice when its page opens: once from the rows alone (columns in the rows' order, default colours, raw dates), then with the table's columns read; it now waits for them. `<WidgetSkeleton shape="rows" | "board" | "chart" bar />` is in `components/grist/shell`, and the frame (`components/grist/frame`) uses it. A widget made earlier gets it with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`.
