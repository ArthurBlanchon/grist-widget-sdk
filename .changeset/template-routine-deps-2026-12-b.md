---
"create-grist-widget": patch
---

The template's `radix-ui` moves to 1.8.2, `lucide-react` to 1.88.0 and `shadcn` to 4.24.1. A new scaffold gets them. Existing widgets can take them through their own Dependabot pull requests, or with `pnpm exec create-grist-widget upgrade` once they are on this release.
