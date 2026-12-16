---
"create-grist-widget": patch
---

`check` and `demo` pull Grist's image again when the registry refuses it (Docker Hub's "toomanyrequests"), after 10, 30 and 60 seconds, instead of failing at once. Nothing to change in an existing widget.
