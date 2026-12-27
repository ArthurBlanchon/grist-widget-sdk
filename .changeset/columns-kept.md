---
"grist-widget-sdk": patch
---

`listColumns()` answers a widget that only reads: the label, type and number format of the columns mapped to it, as they were the last time it kept its columns, was saved in the document or left it. Grist gives them only with full access, which these take for one write. They are kept in the widget's options, under `__columns`, which the widget never sees. Someone from whom the access rules hide such a column can read them there.
