---
"create-grist-widget": minor
---

The template lints with `create-grist-widget/eslint`, the rules the catalog's widgets pass: its `eslint.config.js` is one line, `export { default } from "create-grist-widget/eslint"`. Besides what the template's own configuration checked (ESLint's, typescript-eslint's and React Hooks' recommended rules, and no `grist` global), `pnpm lint` now refuses `dangerouslySetInnerHTML`, `srcDoc`, `eval`, a computed `href` or `src` on an HTML element that doesn't go through `httpUrl()` from `grist-widget-sdk`, and a local function named `httpUrl`. `eslint`, `@eslint/js`, `typescript-eslint`, `eslint-plugin-react-hooks` and `globals`, which the template already installs, are optional peer dependencies of `create-grist-widget`. The template no longer installs `eslint-plugin-react-refresh`, whose one rule it had turned off.

Existing widgets get it with `pnpm exec create-grist-widget upgrade` once they are on this release, which rewrites `eslint.config.js`. After it:

- `pnpm lint` can fail on code that passed before. A link or source from data goes through `httpUrl()` (`<a href={httpUrl(row.Website)}>`), which keeps `http(s)` only. A URL the widget made itself (a `blob:` it fetched, a `mailto:`) disables the line with its reason: `// eslint-disable-next-line no-restricted-syntax -- <why this URL is safe>`. Data rendered as HTML has to go: render it as text.
- A component `shadcn add` wrote into `src/components/ui/` is checked too. shadcn's `chart` sets a `<style>` through `dangerouslySetInnerHTML`: pass the CSS as the element's children instead.
- `eslint-plugin-react-refresh` stays in `package.json` (`upgrade` removes no dependency) and nothing uses it: `pnpm remove eslint-plugin-react-refresh`.
- `eslint.config.js` stays the template's file: `upgrade` replaces an edit made to it, as before.
