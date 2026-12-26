---
"@grist-widgets/duplicate-finder": patch
---

A merge no longer loses data without a word. It is refused when a cell it would delete is hidden from you or in error, and shown again when someone changed the rows while you were confirming. An empty reference in the row kept is filled from the deleted one, as its other blank cells are. When a whole part of the document is hidden from you, the confirmation says that something there may be lost.
