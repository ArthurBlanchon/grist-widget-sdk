---
"grist-widget-sdk": patch
"@grist-widgets/kanban-board": patch
"@grist-widgets/gantt": patch
"@grist-widgets/chart-builder": patch
---

A widget no longer shows an empty table for an instant when its page opens. A real Grist answers a widget before its table has loaded, with no row, then with the rows: `records` and `mappedRecords` now stay `null` through that first answer, for up to a second, so a widget shows its rows at once (a table that has none shows as empty a second later). The Kanban board and the Gantt chart show "Loading…" meanwhile, and the chart draws nothing instead of "Nothing to chart yet". A test of an empty table has to wait for that second: `findByText(…, {}, { timeout: 3000 })`, Testing Library's default being one.
