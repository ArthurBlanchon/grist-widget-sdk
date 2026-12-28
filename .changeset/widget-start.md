---
"create-grist-widget": minor
---

A new widget starts with its page, its settings and a form whose fields are chosen and ordered in the settings, drawn with the catalog's components: you, or your agent, write only its heart, a board, a chart or a calendar of the table's rows. The start lists the rows of any table and opens each in its form. [Your first widget](https://gristwidgets.com/docs/quickstart) turns it into a board. Its `SPEC.md` has a `csp:` line, which lets the form show and add attachments, kept on the document's Grist server: remove it if your widget has no form, or no attachments.

Existing widgets can take the same page with `pnpm exec shadcn add https://gristwidgets.com/r/grist.json`, after `pnpm add date-fns`, which the new components use, and [two checks](https://gristwidgets.com/docs/cli#the-catalogs-components). None has to: `upgrade` leaves your page as it is, and only adds `date-fns` to `package.json`.
