---
"create-grist-widget": patch
---

`create-grist-widget check --standard` no longer says now and then that "Tab is stuck in a loop" in a widget where it isn't. It pressed Tab again before a busy Grist had taken the focus from the widget; it now waits for it.
