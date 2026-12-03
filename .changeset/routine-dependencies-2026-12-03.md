---
"create-grist-widget": patch
---

The template's `@testing-library/jest-dom` moves to 8.0.0, a dev tool its tests use (Dependabot #144). A new scaffold gets it. An existing widget gets it through its own Dependabot pull request, or `pnpm exec create-grist-widget update` once it is on this release; its tests need no change.
