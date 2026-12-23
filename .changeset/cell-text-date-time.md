---
"grist-widget-sdk": patch
---

`cellText()` writes a date and time with its time, on its column's clock: November 30 at 9:30 PM in New York was written `12/1/2026`, its day in UTC. `checkGristCell("DateTime:America/New_York", value)` and `decodeGristValue(value, column)` now give a `Date` that carries the column's `timezone`, as Grist's own dates do; a `Date` without one is written as before, on its UTC day. A formula's error is written as Grist shows it (`#DIV/0!`) and a record as `People[2]`, where both were JSON; `decodeGristValue()` reads a formula's several records (`["r", "People", [1, 2]]`) as a list of them, where it gave one empty reference.

It is also 7 (dates) to 20 times (numbers) faster on a large table: the browser's number and date formats are made once per language, not once per cell.
