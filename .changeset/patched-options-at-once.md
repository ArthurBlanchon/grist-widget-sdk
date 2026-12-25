---
"grist-widget-sdk": patch
---

Once `patchWidgetOptions` has written, `widgetOptions` has the new values at once. Grist sends them back a moment later, and until then a setting just changed could show its old value.
