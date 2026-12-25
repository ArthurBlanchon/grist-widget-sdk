---
"create-grist-widget": patch
---

The template's `AGENTS.md` has a rule for the interface: a widget is drawn with the catalog's Grist components (a field and a cell per column type, a row's files, the form, the settings, the page frame), installed by `pnpm exec shadcn add https://gristwidgets.com/r/grist.json`, never with a second field, form or settings panel of its own; a component that is missing is built in the widget and reported in an issue, so it can join the library.

Existing widgets get the rule with `upgrade`. It applies to what they build from then on: nothing has to be rewritten. The command needs a widget on the template's Base UI components, so one made on Radix moves first (the Upgrading page says how).
