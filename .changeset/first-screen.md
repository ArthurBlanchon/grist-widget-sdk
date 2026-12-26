---
"grist-widget-sdk": patch
---

A widget can propose its columns itself. `App.tsx` exports a `FirstScreen`, made by `defineFirstScreen()` from `grist-widget-sdk/app`, which shows until the required columns are chosen, in the place of Grist's grey page and of "Map your columns". It gets a preview of the widget on the person's own rows, which can't write, and a function that keeps the columns in one write. A widget without one, or whose columns are mapped, sees no change.
