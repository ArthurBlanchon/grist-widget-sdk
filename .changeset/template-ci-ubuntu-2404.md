---
"create-grist-widget": patch
---

The template's `grist` CI job (the check a pull request into `main` runs in a real Grist) runs on `ubuntu-24.04` instead of `ubuntu-latest`: some GitHub `ubuntu-26.04` runners come with an empty `ubuntu.sources` (actions/runner-images#15501), so `playwright install --with-deps` fails there before the check runs. A new scaffold gets it. Existing widgets can take it with `pnpm exec create-grist-widget upgrade` once they are on this release, which rewrites `.github/workflows/ci.yml`; until then a failed `grist` job showing `Unable to locate package` is that runner's, and a re-run on another runner passes.
