---
"create-grist-widget": minor
---

The template builds with `create-grist-widget/vite`, the build the catalog's widgets use: its `vite.config.ts` is one line, `export default widgetViteConfig(import.meta.dirname)`. Besides what the template's own configuration did (React, Tailwind, the `@` alias, Vitest on jsdom), `pnpm build` now writes a Content Security Policy into the built page (its own scripts, styles, fonts and requests only; no inline script, no eval), ships a pinned copy of Grist's plugin API next to the page in place of the `docs.getgrist.com` script, and writes `dist/licenses.json` and `dist/THIRD-PARTY-NOTICES.txt`. Assets are referenced by relative URLs. `vite`, `@vitejs/plugin-react` and `@tailwindcss/vite`, which the template already installs, are optional peer dependencies of `create-grist-widget`.

Existing widgets get it with `pnpm exec create-grist-widget upgrade` once they are on this release, which rewrites `vite.config.ts` and the `test` script (`vitest run --passWithNoTests`). After it:

- A widget that calls another host (an API, images or fonts from elsewhere) must declare it, or the built widget's policy refuses the request: add a `SPEC.md` at the root whose front matter says so, e.g. `csp: connect-src https://api.example.com`. `connect-src grist` is the document's own Grist server, which `fetchWithAuth()` needs. `create-grist-widget check` prints each refusal; the dev server sets no policy.
- `index.html` must keep its `<meta charset>` and the `<script src="https://docs.getgrist.com/grist-plugin-api.js"></script>` tag as the template wrote them: the build stops, naming the one it misses.
- `vite.config.ts` stays the template's file: `upgrade` replaces an edit made to it (a plugin, an alias), as before.
