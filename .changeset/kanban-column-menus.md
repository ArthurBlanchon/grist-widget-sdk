---
"@grist-widgets/kanban-board": minor
"create-grist-widget": patch
---

The board has two menus above it, as the Gantt chart: "One column per" picks the column whose values make the board's columns, and "Group by" the one that groups the cards in rows, or none. Each person's pick is their own, kept in their browser; the settings hold everyone's start, and the mapped Status and Lane columns stay the start of a board made before. Moving a card, or adding one, writes the column picked. In the shared frame, `add()` takes a value for a column the widget doesn't map, named by its own id.
