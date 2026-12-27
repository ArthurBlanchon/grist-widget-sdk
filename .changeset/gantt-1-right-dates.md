---
"@grist-widgets/gantt": patch
---

Moving a bar writes the dates it shows. In Weeks, the scale the chart opens on unless you chose another, a moved bar could write dates a week off, and a bar resized after its dates had changed elsewhere put the old ones back: check the tasks that were moved with the mouse before this version. A bar now follows its row when the dates change in the table, and goes back when Grist refuses its new dates.
