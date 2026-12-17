---
"create-grist-widget": patch
---

The template's `grist` CI job removes the runner's Microsoft apt source (packages.microsoft.com, none of the widget's) before `playwright install --with-deps chromium`: when that source answers 403, `apt-get update` failed and the check with it. A new scaffold gets it. Existing widgets can take it with `pnpm exec create-grist-widget upgrade` once they are on this release, which rewrites `.github/workflows/ci.yml`; until then, a failed `grist` job showing `packages.microsoft.com … 403 Forbidden` is the runner's, and a re-run passes.
