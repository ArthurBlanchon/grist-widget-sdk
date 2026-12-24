---
"grist-widget-sdk": patch
---

The emulator sends a date as Grist does. A Date or DateTime column's cell reached a widget as seconds since the epoch unless the widget declared the column's type; it now arrives as a `Date` (a DateTime's with its column's `timezone`), and as `["d", seconds]` or `["D", seconds, timezone]` with `keepEncoded`. A test that expected the number from an untyped column expects the `Date` now.
