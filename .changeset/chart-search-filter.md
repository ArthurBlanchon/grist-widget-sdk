---
"@grist-widgets/chart-builder": patch
"create-grist-widget": patch
---

The chart has the search and the filters of the Kanban board and the Gantt chart, in its header: type a text to chart only the categories that hold it, or choose "Filter by" to keep some categories, or a period when they are dates. With full access, the section's other choice, reference and date columns filter too. They are your own, kept in your browser: nobody else's chart changes. For a widget made with `create-grist-widget`: `components/grist/find` also exports `noFind`, for a page that keeps a find with `useRemembered` itself.
