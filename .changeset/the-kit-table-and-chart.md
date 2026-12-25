---
"grist-widget-sdk": minor
"create-grist-widget": minor
---

`grist-widget-sdk/kit` draws rows four more ways: `GristTable`, `GristCard`, `GristPanel` (one row at the side, which follows its changes) and `GristChart` (rows grouped by a column or a month, summed or counted, in the column's format). `@/components/ui/chart` is in the kit too. New dependency: `recharts`, which the template now lists; a widget without a chart doesn't load it.
