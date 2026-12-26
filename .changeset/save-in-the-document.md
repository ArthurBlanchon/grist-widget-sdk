---
"grist-widget-sdk": minor
"create-grist-widget": minor
---

A widget can be saved in the document from its own settings, and then works without its site (Grist 1.7.22 and later). When its `SPEC.md` declares `saved:`, "About this widget" shows its version and saves it there; once saved, it looks for an update, installs it, and returns the widget to its address. Each is one change that one Undo takes back, and the mapping, the settings and the access stay. A new major version is offered as such, and the widget's address becomes that major's. The screen a saved widget shows when it stops working offers them as well. A file that arrives damaged is refused. A widget without `saved:` carries none of it.
