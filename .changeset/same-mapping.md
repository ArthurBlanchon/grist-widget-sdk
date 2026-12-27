---
"grist-widget-sdk": patch
---

`useGrist().mappings` stays the same object until the mapping changes, as the [Performance](https://gristwidgets.com/docs/sdk/guide/performance) page says: a widget that computes its rows from it no longer does so again each time a row is selected.
