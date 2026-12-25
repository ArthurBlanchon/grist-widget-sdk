---
"grist-widget-sdk": patch
---

The emulator sends a `Date` that a row holds as Grist sends a date. A test's `rows: [{ Due: new Date(…) }]`, or a `Date` a widget wrote, reached a widget as seconds since the epoch unless the widget declared the column's type; it now arrives as a `Date` (a DateTime column's with its `timezone`), as a date stored in seconds does. A test that expected the number from an untyped column expects the `Date` now.
