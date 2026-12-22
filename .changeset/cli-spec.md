---
"create-grist-widget": patch
---

`create-grist-widget spec` checks a widget's `SPEC.md` against its tests and its declaration: every acceptance criterion (`- **AC-1** …`) is named by a test (`it("AC-1 …")`) or says `(no test: <why>; proof: <where>)`; the `## Columns` table, the `title:` and the `access:` are the ones `defineGristWidget()` declares (a column's Grist type: the table a reference points to, `Ref:People`, may be written or left out); and `**AC-volume**`, when the spec lists it under `## Standard criteria`, has a test that calls `expectVolume()`. It is the check the catalog's widgets pass, without the catalog's own rules. Existing widgets have nothing to do: a widget without a `SPEC.md` doesn't run it.
