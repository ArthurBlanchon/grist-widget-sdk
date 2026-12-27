---
"@grist-widgets/chart-builder": patch
---

A series has its column's own name, "Dépensé" where it read "Depense", and its numbers their column's format: `18 400 €`, `12 %`, in the legend, the tooltip and the axis. The chart notes both when it keeps the columns it proposes, or is saved in your document. For a chart you already have, once it runs this version: give it full access in Grist's panel, then click "Save in the document" or "Return to its address", whichever its settings end with. The same refreshes them after you rename or format a column. A column that an access rule can hide from someone stays as before. After adding such a rule, do the same: until then, anyone who can open the document can still find that column's name and format in it, never its values.
