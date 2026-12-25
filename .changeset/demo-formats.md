---
"grist-widget-sdk": patch
"create-grist-widget": patch
---

Demo data can say how a number or a date is written: `formats: { Price: { numMode: "currency", currency: "EUR" }, Due: { dateFormat: "MMMM D, YYYY" } }` on a table of `GristWidgetDemo` gives those columns that cell format in the document `pnpm demo` and the demo page open. A column it names that isn't a number or a date stops `demo` with the reason.
