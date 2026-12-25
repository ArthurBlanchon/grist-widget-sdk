---
"grist-widget-sdk": patch
---

A write that fails always rejects with a `GristWriteError`, whose `reason` says why: `"refused"` with Grist's words in `message`. With `alert: false`, as in `w.table.update(records, { alert: false })`, a widget shows the failure itself. An `addRecord()` that nobody awaits no longer logs an unhandled rejection. Nothing to change in a widget: the error is still an `Error`, with the same message.
