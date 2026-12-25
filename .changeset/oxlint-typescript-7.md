---
"create-grist-widget": minor
---

A widget is linted by Oxlint and type-checked by TypeScript 7, both many times faster. `create-grist-widget/oxlint` replaces `create-grist-widget/eslint`, which is gone. It refuses the same things, and React's rules find a few places more.

Existing widgets can run `pnpm exec create-grist-widget upgrade`: it writes `oxlint.config.ts`, deletes `eslint.config.js`, changes the `lint` script and moves TypeScript to 7. Then, by hand:

- `pnpm remove eslint @eslint/js eslint-plugin-react-hooks globals typescript-eslint`;
- in each line `pnpm lint` names, `eslint-disable-next-line no-restricted-syntax` becomes `oxlint-disable-next-line grist/http-url` (`grist/no-html` for `srcDoc` and `dangerouslySetInnerHTML`);
- a line a `react/…` rule names is fixed, or exempted with its reason: `// oxlint-disable-next-line react/<rule> -- <why>`;
- a widget that holds [the catalog's components](https://gristwidgets.com/docs/cli#the-catalogs-components) can take them again, already exempted: `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite`, which also undoes the widget's own changes to them.
