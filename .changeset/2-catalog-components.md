---
"create-grist-widget": minor
---

A widget that holds [the catalog's components](https://gristwidgets.com/docs/cli#the-catalogs-components) takes them again with this release: the copies made before it use names that `grist-widget-sdk` no longer has. After `pnpm exec create-grist-widget upgrade`, which adds `recharts` for the chart they now have, run `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, which also undoes the widget's own changes to them. Then:

- delete the five files they no longer have, which would break the type check: `form.tsx`, `form-state.ts`, `number.ts` and `settings.tsx` in `src/components/grist/`, and `stored.ts` in `src/lib/grist/`. `useGristForm()` draws a form, `defineSettings()` the settings, and the SDK reads and writes a cell;
- `useTableColumns()` gives `{ columns, reading, error }`: the columns are in `columns`, and `RecordSheet` takes that whole answer as its `columns`. They are read again after each write of the widget, since Grist gives a new column its type with its first value.
