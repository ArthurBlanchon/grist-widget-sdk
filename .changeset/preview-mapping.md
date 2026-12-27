---
"grist-widget-sdk": patch
---

In a first screen's preview, `useGrist().mappings` is `null` for a declared column that isn't chosen, as Grist says it. It was missing.
