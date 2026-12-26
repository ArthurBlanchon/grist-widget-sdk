---
"create-grist-widget": minor
---

A widget's lint refuses a cell converted by hand (`grist/no-hand-parsing`): `Number(row.Price)`, `new Date(row.Due)`, `new Date(seconds * 1000)`, `cell[0] === "L"`. The SDK has read the cell already, and `Number(null)` turns an amount that is hidden or in error into 0.

A widget that holds [the catalog's components](https://gristwidgets.com/docs/cli#the-catalogs-components) and takes them again deletes four files they no longer have: `form.tsx`, `form-state.ts` and `number.ts` in `src/components/grist/`, and `stored.ts` in `src/lib/grist/`. Left there, they break the type check and the lint. `useGristForm()` draws a form, and the SDK reads and writes a cell.
