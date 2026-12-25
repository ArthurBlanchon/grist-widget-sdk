---
"grist-widget-sdk": patch
---

`applyActions` and `uploadAttachment` take `alert: false` too: a widget that says itself why a write or an upload failed no longer shows the failure twice.
