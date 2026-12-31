---
"@grist-widgets/kanban-board": patch
"create-grist-widget": patch
---

The Kanban board's image for a slide now draws the board's own cards, with their notes, fields and due date: what a card shows on the board, it shows on the slide. Each column holds the cards that fit whole, and a switch of the dialog keeps the titles only. A new widget's `SlideFit` (`components/grist/slide`) does this for any list of a widget's own components; a widget made earlier gets it with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, and has nothing else to do.
