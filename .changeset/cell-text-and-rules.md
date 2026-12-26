---
"grist-widget-sdk": minor
---

`gristCellText` writes attachments as "2 files", in the widget's language, instead of their internal numbers: a widget that groups rows by this text now puts rows with as many files together. Given its column, it writes a reference that shows nothing as `People[2]` in every Grist: from 1.7.12 it wrote `2`. `gristErrorText(error)` says why a call failed, for a person to read: when the document's access rules refuse, it says so in the widget's language, as the alert does.
