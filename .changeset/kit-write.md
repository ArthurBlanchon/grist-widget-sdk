---
"grist-widget-sdk": minor
---

`w.write()` makes several changes as one, in one table or more: an invoice and its lines. All of them are written, or none, and one Undo in Grist takes them back; a row it adds can be referred to in the same write. An update given `seen` of a row deleted meanwhile says so, instead of Grist's "AssertionError docactions".
