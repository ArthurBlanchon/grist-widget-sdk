---
"create-grist-widget": patch
---

The template's development dependencies move up (Dependabot #182): `@types/node` 26.6.11, `@types/react` 19.3.3, `typescript-eslint` 8.74.0 and `vitest` 5.1.2. A new scaffold gets them. Existing widgets get the same updates from their own Dependabot pull requests, or with `pnpm exec create-grist-widget upgrade` once they are on this release; nothing to do by hand.
