---
"grist-widget-sdk": patch
---

`setWidgetOptions` and `patchWidgetOptions` write what they were given, even when the caller changes its object before they do, and `widgetOptions` has the new values as soon as they are written: a setting just changed could show its old value for a moment.
