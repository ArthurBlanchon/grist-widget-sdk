---
"create-grist-widget": minor
---

A widget is linted by Oxlint and type-checked by TypeScript 7, both many times faster. `create-grist-widget/oxlint` replaces `create-grist-widget/eslint`, which is gone; it refuses the same things.

Existing widgets can run `pnpm exec create-grist-widget upgrade`: it writes `oxlint.config.ts`, deletes `eslint.config.js`, changes the `lint` script and moves TypeScript to 7. Then, by hand:

- `pnpm remove eslint @eslint/js eslint-plugin-react-hooks globals typescript-eslint`;
- in each line `pnpm lint` names, `eslint-disable-next-line no-restricted-syntax` becomes `oxlint-disable-next-line grist/http-url` (`grist/no-html` for `srcDoc` and `dangerouslySetInnerHTML`).
