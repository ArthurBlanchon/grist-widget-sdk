---
"@grist-widgets/gantt": patch
"create-grist-widget": patch
---

The Gantt chart has two menus over the rows' names: "Group by" chooses the column that makes its sections, and "One row per" the column whose values share a row (a person, a team), among the table's Text, Choice and Reference columns, mapped to the widget or not. A choice is your own, kept in your browser; the widget's configuration sets what everyone starts on, and a chart that maps Group and Sequence columns starts on them as before. In a widget made from the template, `column()` is a new kind of setting, and `useColumnPick` and `<ColumnPick>` (`@/components/grist/column-pick`) make such a menu; an existing widget has nothing to do.
