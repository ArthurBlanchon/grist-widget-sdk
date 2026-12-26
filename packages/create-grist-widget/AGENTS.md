# Agent guide: `create-grist-widget` (`packages/create-grist-widget`)

The CLI (`create`, `upgrade`, `demo`, `release`, `protect`, `check`,
`spec`, `verify-release`, `release-check`, `update`) and
`grist-widget-deploy`, the deploy that every widget's workflow runs. The
template it scaffolds is `templates/grist-widget-template-vite/`, embedded
at build time (`scripts/build-template.mjs`).

## Rules

- **Try a template or CLI change on a real widget before its pull request
  merges.**
  - Scaffold one, or take one made from an older template, and give it
    what unit tests don't foresee: shadcn registries in `components.json`,
    providers or `lazy()` around `App`, mocks in the smoke test.
  - Run the changed `upgrade` (or scaffold), then `pnpm typecheck`,
    `pnpm lint`, `pnpm test`, `pnpm build` and `pnpm e2e:grist <dir>`.
  - CI's `create-widget` job scaffolds, upgrades and builds with the
    packed CLI and SDK on every push to `main`;
    `template-canary.yml` scaffolds and deploys with the published ones.
- **Before `upgrade` rewrites an older widget's `src/main.tsx`,** compare it
  with the template's, and move what is the widget's own (a provider, a
  `lazy()`) into `src/app/App.tsx` first.
- **The template's files** are `TEMPLATE_FILES` in `src/upgrade.mjs`. The
  Upgrading docs page lists them, and a test keeps the two in step. A
  widget's own files are never rewritten, apart from the renamed SDK names
  the codemods change (`src/codemods.mjs`).
- **`grist-widget-deploy` imports Node built-ins only.** It runs in widgets'
  CI before their dependencies matter, and a test pins its imports.
- **A template change's changeset says what an existing widget has to
  do**, if anything ("Existing widgets can …"). Scaffolded repositories
  never receive template files again except through `upgrade`.
- **Run `scripts/smoke/*` one at a time** locally: they share
  `packages/core/dist`, and one rebuilds it under the other.

## Commands

| Intent | Command |
| --- | --- |
| Build (embeds the template) | `pnpm --filter create-grist-widget build` |
| Test | `pnpm --filter create-grist-widget test` |
| Lint | `pnpm --filter create-grist-widget lint` |

## Path map

| Concept | Path |
| --- | --- |
| The CLI | `bin/create-grist-widget.mjs` |
| The deploy | `bin/grist-widget-deploy.mjs`, `src/deploy.mjs` |
| upgrade, and the template's file list | `src/upgrade.mjs` |
| Codemods for renamed SDK names | `src/codemods.mjs` |
| release, protect, update (a branch and its pull request into dev: `src/branch-pr.mjs`) | `src/release.mjs`, `src/protect.mjs`, `src/update.mjs` |
| check (a widget in a real Grist; the catalog's `pnpm e2e:grist` runs it), verify-release, release-check | `src/check.mjs`, `src/verify-release.mjs`, `src/release-check.mjs` |
| spec (a widget's spec against its tests and declaration; the catalog's `pnpm check:widgets` builds on it) | `src/spec.mjs` |
| demo (local Grist, demo page) | `src/demo.mjs`, `src/grist-local.mjs`, `src/demo-page.mjs` |
| A widget's build: Vite configuration, CSP, the plugin API it ships, the page a document can hold (the catalog builds with it) | `src/vite.mjs`, `src/csp.mjs`, `src/plugin-api.mjs`, `src/plugin-api/`, `src/saved.mjs` |
| A widget's lint rules (the catalog lints with them) | `src/oxlint.mjs`, `src/oxlint-rules.mjs` |
| Template embedding | `scripts/build-template.mjs` |
| The template's source | `../../templates/grist-widget-template-vite/` |
| Tests | `tests/` |
| Changelog (generated) | `CHANGELOG.md` |
