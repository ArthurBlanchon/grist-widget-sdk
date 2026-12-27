---
"grist-widget-sdk": patch
---

A widget can propose its columns itself. `App.tsx` exports a `FirstScreen`, made by `defineFirstScreen()` from `grist-widget-sdk/app`, which shows until the widget has a first column, in the place of Grist's grey page. It gets a preview of the widget on the person's own rows, which can't write, and a function that keeps the columns in one write. For a widget whose `SPEC.md` has a `saved:` line, that write also saves it in the document, when it is there once. A widget without a `FirstScreen` is as it was.
