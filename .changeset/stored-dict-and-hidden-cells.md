---
"grist-widget-sdk": patch
---

`decodeGristValue()` reads three more of the forms Grist stores, which it took for lists: a formula's dict (`["O", { n: 3 }]`) is that object, where its content was lost; a value Grist has no type for (`["U", "{1, 2}"]`, a set or a duration) is its text; a cell the document's access rules hide (`["C"]`) is `{ __censored: true }`, which `cellText()` writes `CENSORED`, as Grist's cell does. `cellText()` writes a record held in a dict as `People[2]`.

The `GristDecodedValue` type gains the hidden cell's marker and a formula's dict. Code that tells a reference by ruling out an error (`!("__error" in value)`, then `value.rowId`) no longer compiles: test `"__ref" in value`.
