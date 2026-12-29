---
"create-grist-widget": patch
---

A new widget's list starts with a search and a filter of the person's own, with a criterion (AC-3) and its test. An existing widget has nothing to do; to add them, take the components with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, then in the heart: `const { rows, ...found } = useRowFind({ rows: all, columns, text })`, `<SearchAndFilter {...found} />` inside `<Tools>` and `<FilterBar {...found} />` above the rows.
