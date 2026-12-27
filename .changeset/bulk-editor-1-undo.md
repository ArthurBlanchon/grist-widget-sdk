---
"@grist-widgets/bulk-editor": patch
---

Undo puts back only the cells that nobody has changed since, and says how many it left. It wrote the old values over a colleague's. If a row changes while you are confirming, nothing is written, and the widget asks you to look again.
