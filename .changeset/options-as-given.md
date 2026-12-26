---
"grist-widget-sdk": patch
---

`setWidgetOptions` and `patchWidgetOptions` write what they were given, even when the caller changes its object before they do.
