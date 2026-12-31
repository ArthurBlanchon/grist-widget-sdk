---
"create-grist-widget": patch
---

`<WidgetFrame skeleton="board">` (or `"chart"`) draws, while Grist is read, the shapes of what the widget shows; lines without it, as before. The Kanban board's page is drawn by the frame, as the Gantt chart's: nothing a person sees changes there.
