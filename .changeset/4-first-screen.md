---
"grist-widget-sdk": patch
---

A widget can propose its columns itself. `App.tsx` exports a `FirstScreen`, made by `defineFirstScreen()` from `grist-widget-sdk/app`, which shows until the widget has a first column, in the place of Grist's grey page. It gets a preview of the widget on the person's own rows, which can't write, and a function that keeps the columns in one write, which one Undo takes back. A widget that only reads asks for full access for that write alone. If its `SPEC.md` has a `saved:` line, the same write saves the widget in the document. A widget without a `FirstScreen` is as it was. [How to write one](https://gristwidgets.com/docs/sdk/guide/column-mapping#a-first-screen-of-your-own).
