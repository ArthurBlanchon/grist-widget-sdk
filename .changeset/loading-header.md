---
"@grist-widgets/kanban-board": patch
"create-grist-widget": patch
---

The Kanban board shows its header (its title and the settings' button) while it loads, over the skeleton, as the widgets made from the template do. A new widget's `AGENTS.md` says how a widget waits: its header, then `<WidgetSkeleton />`, and its content drawn once. `WidgetSkeleton` no longer takes `bar`. Nothing to do in an existing widget.
