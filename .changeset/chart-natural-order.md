---
"@grist-widgets/chart-builder": patch
"create-grist-widget": patch
---

Chart builder: categories, series and small charts follow their column's own order: dates by day, numbers by size, a Choice column's choices as Grist lists them. A text keeps the rows' order. For a widget made with `create-grist-widget`: `groupRows`, `buildData` and `seriesBy` take the column's `choices` as a last argument.
