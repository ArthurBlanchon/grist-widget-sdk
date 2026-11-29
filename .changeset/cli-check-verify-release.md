---
"create-grist-widget": minor
---

Two commands check a widget the way the catalog checks its own (ADR 0026):

- `create-grist-widget check [<widget dir>...]` runs the widget's build in a real Grist (Docker, a pinned image), on a document made from its declaration. It passes when the widget renders, with no uncaught error. `--axe`, `--themes`, `--strict-console` and `--standard` add the catalog's criteria. `--baseline <gh-pages checkout>` compares the build with its last release, pixel by pixel, and reports the result without failing on it. Playwright and axe-core are optional peer dependencies: install them in the widget (`pnpm add -D playwright axe-core`, then `pnpm exec playwright install chromium`).
- `create-grist-widget verify-release <version url> [--channel <url>]... [--version <x.y.z>]` checks a deployed release. The version's folder and the files its page references must answer, each channel must serve the same build, and its metadata must name the version. It tries again for up to `--wait` seconds while GitHub Pages catches up.

Existing widgets can run both as they are. The template doesn't call them yet.
