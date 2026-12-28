---
"grist-widget-sdk": patch
---

`listColumns()` answers a widget that only reads: the label, type and number format of the Numeric, Int and Any columns mapped to it, as they were the last time it kept its columns, was saved in the document or left it. Grist gives them only with full access, which these take for one write. They are kept in the widget's options, under `__columns`, which the widget never sees; one that calls no `listColumns()` has them kept by its first screen alone, until its next save. A column that an access rule can hide from someone isn't kept, nor any while the document publishes a form or when the person who saves isn't shown the rules. After a rule or a form is added, until the next save, the ids of the table and the column, the label and the number format stay readable there, never the values.
