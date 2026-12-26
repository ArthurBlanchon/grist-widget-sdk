---
"grist-widget-sdk": minor
---

A widget whose `SPEC.md` declares `saved: by itself` saves itself in the document when someone gives it full access, and says so. Opening a document never saves it, and one Undo returns it to its address. If anything stops the save, the widget stays at its address and works.
