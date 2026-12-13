---
"grist-widget-sdk": minor
---

`w.mappings` now types what Grist sends: `GristWidgetColumnMap` allows `null` for a declared column left unmapped. Code that read a mapping as `string | string[] | undefined` checks for `null` too (`if (!mapping)` already does).
