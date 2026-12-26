---
"grist-widget-sdk": minor
---

A document can have its own theme. In the settings of a widget with full access, **Theme** takes a theme made for shadcn, pasted as the sites give it, and applies it to every widget of the document that comes from the same site, in one change that one Undo takes back. It goes over Grist's colours, in the light and in the dark. Only colours, `--radius` and `--font-sans` are taken, never an address. A pasted colour is kept as it is; the settings name those that are hard to read, and a switch, off by default, makes text, links and outlines lighter or darker where they need it, while a button keeps its colour. Whoever reads Grist in high contrast keeps it. A widget added later offers the theme in its settings. A widget has nothing to do; `__theme` is now a reserved key of its options, which it never sees.
