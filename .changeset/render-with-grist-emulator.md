---
"grist-widget-sdk": patch
---

`renderWithGrist(<App />, { widget, emulator: { widgetOptions } })` type-checks without a `document`, as the docs write it: the table is made from the widget's declaration. The emulator's `grist.fetchSelectedTable({ format: "rows" })` is typed as rows.
