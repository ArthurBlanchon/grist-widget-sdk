---
"grist-widget-sdk": minor
"create-grist-widget": minor
---

`grist-widget-sdk/kit`: the parts most widgets are made of. `useTable()` gives the section's rows as plain values under their column ids (`r.Price`), and a column that isn't there is an error that lists those that are. `GristPage`, `GristList`, `GristValue` (a cell as Grist shows it, a hidden one or an error included), `GristButton` (writes to a row, never over what someone else just changed) and `GristFilter` draw them. In a widget built with `create-grist-widget/vite`, `@/components/ui/<name>` is the widget's own shadcn component, or the kit's when it has none. New dependencies: `@base-ui/react`, `class-variance-authority`, `clsx` and `tailwind-merge`, which a widget made from the template already has. `gristCellValue(cell, type)` is a cell's plain value.
