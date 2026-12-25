---
"grist-widget-sdk": minor
---

The emulator answers a widget as a real Grist does, and its tests compare the two at every change. Your tests may see:

- **A value written is converted to its column's type**, as Grist stores it: `"12"` in a Numeric column is `12`, `"2026-11-12"` in a Date one is that day, a bare array is an error cell (write `["L", …]`, or use `mapBack` and `encodeGristCell`).
- **A new row** has its type's empty cell: `""` in a Text or Choice column, `0` in a Numeric, Int or Ref one, `false` in a Bool one, `null` elsewhere.
- **A reference** that shows its row id, or that is asked for with `expandRefs: false`, is Grist's `{ tableId, rowId }` in `w.record` and `w.records`, where it was a number. `w.mappedRecord` still gives a declared `Ref` column's row id.
- **`grist.selectedTable` and `grist.getTable()`** need full access to write, take and return what Grist's do, and `upsert` updates the first row that matches, not every one, unless `onMany: "all"`.
- **A refusal** has Grist's message (`Invalid column "ghost"` from a table, `[Sandbox] KeyError 'ghost'` from `applyUserActions`), and changes nothing: not the actions before the refused one either.

What the emulator doesn't model, it says: an error that starts with `Not modelled by the emulator`.
