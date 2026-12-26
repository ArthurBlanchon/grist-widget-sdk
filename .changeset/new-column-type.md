---
"grist-widget-sdk": minor
---

The kit's settings read the table's columns again after the widget writes: Grist gives a new column its type with its first value, and the settings of a form's fields kept the old one. They also say when the columns can't be read, instead of listing none.

If your widget has its own copy of the kit's `form-settings.tsx`, `useTableColumns()` now gives `{ columns, reading, error }`: the columns are in `columns`. `RecordSheet` takes that whole answer as its `columns`.
