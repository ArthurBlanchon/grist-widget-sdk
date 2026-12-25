---
"grist-widget-sdk": minor
"create-grist-widget": minor
---

`grist-widget-sdk/kit` draws rows four more ways: `GristTable`, `GristCard`, `GristPanel` (one row at the side, which follows its changes) and `GristChart` (rows grouped by a column or a month, summed or counted, in the column's format). `useTable("Clients")` reads another table of the document, and a `GristButton` writes to the table its row is from. `grist-widget-sdk/kit/settings` lists a widget's settings and makes the view Grist opens for them. `@/components/ui/chart` is in the kit too. New dependency: `recharts`; a widget without a chart doesn't load it.

The template now lists `recharts` too. An existing widget has nothing to do, unless it copies the kit's parts from the shadcn registry: `pnpm exec create-grist-widget upgrade` adds it.
