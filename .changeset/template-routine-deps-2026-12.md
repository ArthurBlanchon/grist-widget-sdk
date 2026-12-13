---
"create-grist-widget": patch
---

The template's dependencies move to their latest patch and minor releases: `@vitejs/plugin-react` 6.3.1, `vite` 8.4.1, `globals` 17.15.0, `lucide-react` 1.87.0, `tailwind-merge` 3.7.3, `shadcn` 4.24.0, `playwright` 1.65.2, `prettier` 3.10.2. A new scaffold gets them. Existing widgets can take them through their own Dependabot pull requests, or with `pnpm exec create-grist-widget upgrade` once they are on this release.
