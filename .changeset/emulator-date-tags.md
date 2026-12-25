---
"grist-widget-sdk": patch
---

The emulator decodes a date stored with its tag. A cell holding `["d", seconds]` or `["D", seconds, timezone]`, as a column that isn't a Date or DateTime holds a date (an Any column, say), reached a widget as that array; it now arrives as a `Date`, as in Grist, and keeps its tag with `keepEncoded` and from `docApi.fetchTable`.
