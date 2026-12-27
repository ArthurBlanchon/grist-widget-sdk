---
"grist-widget-sdk": patch
---

A document can have its own theme. In the settings of a widget with full access, **Theme** takes a theme made for shadcn, pasted as the sites give it, and applies it to every widget of the document that comes from the same site, in one change that one Undo takes back. It goes over Grist's colours, in the light and in the dark, but not over its high contrast. Only colours, `--radius` and `--font-sans` are taken, never an address. The settings name the colours that are hard to read, and a switch, off by default, makes text, links and outlines lighter or darker where they need it.

A widget has nothing to do. `__theme` is now a reserved key of its options, which it never sees.
