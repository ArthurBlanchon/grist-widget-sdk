---
"create-grist-widget": patch
---

The template's `AGENTS.md` names the catalog's Grist components (a field and a cell per column type, the form, the settings, the page frame) and the command that writes them into a widget: `pnpm exec shadcn add https://gristwidgets.com/r/grist.json`. Existing widgets get the line with `upgrade`; the command itself needs a widget on the template's Base UI components.
