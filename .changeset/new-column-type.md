---
"grist-widget-sdk": minor
---

In the components that the site's shadcn registry serves, `useTableColumns()` (`form-settings.tsx`) reads the table's columns again after the widget writes: Grist gives a new column its type with its first value, and the settings of a form's fields kept the old one. It now gives `{ columns, reading, error }`: the columns are in `columns`, and `RecordSheet` takes that whole answer as its `columns`. A widget that has a copy of these components keeps it as it is until it takes them again.
