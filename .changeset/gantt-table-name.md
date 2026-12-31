---
"@grist-widgets/gantt": patch
"create-grist-widget": patch
---

The Gantt chart's header is your table's name after the number of its rows on the chart ("20 Works"), in place of "Gantt chart", and the widget no longer calls your rows "tasks": the header's button is "Add to Works", and the form and the messages say "row". In a widget made from the template, `<WidgetFrame>` without a `title` shows the table's name the same way, `newRow` alone words its button "Add to <table>" (`newRow="New order"` still gives your words), and the heart is given `tableName`. An existing widget has nothing to do.
