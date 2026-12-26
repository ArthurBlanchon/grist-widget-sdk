---
"grist-widget-sdk": patch
---

`applyActions`, `uploadAttachment` and `table.destroy` take `alert: false` too: a widget that says itself why a write, an upload or a deletion failed no longer shows the failure twice.
