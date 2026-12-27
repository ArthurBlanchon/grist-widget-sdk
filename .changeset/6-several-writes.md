---
"grist-widget-sdk": patch
---

`w.write()` makes several changes as one, in one table or more: an invoice and its lines. All of them are written, or none, and one Undo in Grist takes them back; a row it adds can be referred to in the same write.
