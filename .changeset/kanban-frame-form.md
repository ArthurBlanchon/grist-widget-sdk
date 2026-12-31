---
"@grist-widgets/kanban-board": patch
"create-grist-widget": patch
---

The Kanban board opens a card, and adds one from "New card", in the shared frame's form. After a card is deleted, the page says so at its foot, and that Grist's Undo brings it back. For a widget made with `create-grist-widget`: the heart's `open()` also takes `{ id, name }`, a row that the section doesn't show (its link or its filter leaves it out), to open it in the form.
