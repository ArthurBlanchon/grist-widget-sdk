---
"grist-widget-sdk": patch
---

`parseGristInput(column, text)` reads what a person types for a cell as Grist itself reads it, in the document's locale: `"1,234"` is 1234 in an English document and 1.234 in a French one. `gristInputText(column, value)` gives the text to put in the box, which reads back as the same value. The emulator stores a day (`"2026-03-16"`) written to a Date column as a date, as Grist does.
