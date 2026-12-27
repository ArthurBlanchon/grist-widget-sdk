---
"grist-widget-sdk": patch
---

Widgets that share one version number, as this catalog's do, can say in `versions.json` which version last changed each of them (`changed`). A widget saved in a document is then told of an update only when there is something in it for that widget. Without the field, it is told of every newer version, as before.
