---
"grist-widget-sdk": patch
---

`gristCellText` writes attachments as "2 files", in the widget's language, instead of their internal numbers. Given its column, it writes a reference that shows nothing as `People[2]` in every Grist: from 1.7.12 it wrote `2`. A write that an access rule refuses says so in the widget's language first, with Grist's own words after.
