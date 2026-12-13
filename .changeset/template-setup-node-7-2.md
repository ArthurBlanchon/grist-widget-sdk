---
"create-grist-widget": patch
---

The template's workflows (`ci.yml`, `deploy.yml`, `sdk-update.yml`) use `actions/setup-node` 7.2.0, pinned to its commit as before. A new scaffold gets it. Existing widgets can take it with `pnpm exec create-grist-widget upgrade` once they are on this release; their own Dependabot may also open the same update.
