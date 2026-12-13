---
"grist-widget-sdk": minor
---

`w.mappings` now types what Grist sends: `GristWidgetColumnMap` allows `null` for a declared single column left unmapped (an `allowMultiple` one reads `[]`). Code that read a mapping as `string | string[] | undefined` checks for `null` too (`if (!mapping)` already does).
