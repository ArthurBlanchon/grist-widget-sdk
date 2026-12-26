---
"grist-widget-sdk": minor
---

A widget that needs full access and whose `SPEC.md` declares `saved: by itself` saves itself in the document when someone gives it that access, and says so. Opening a document never saves it, and one Undo returns it to its address. If anything stops the save, the widget stays at its address and works. When several people are on the page, the save can be another's: the Undo of the person who gave the access then leaves an empty widget, until the other one undoes too, or the widget is added again.
