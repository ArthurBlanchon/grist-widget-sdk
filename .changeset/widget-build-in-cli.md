---
"create-grist-widget": patch
---

The package now holds the build the catalog's widgets use (`src/vite.mjs`, `src/csp.mjs`, `src/plugin-api.mjs` and the pinned copy of Grist's plugin API): the Vite configuration, the Content Security Policy written into the built page, the plugin API shipped next to it, and the inventory of third-party licences. Nothing changes for a scaffolded widget yet: the template still builds with its own `vite.config.ts`, and a later release lets it adopt this one. The package is about 850 kB larger unpacked, the plugin API's file.
