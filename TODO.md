# TODO

The work left, one line each, in order. The maintainer's brief picks what
to take; an item done leaves this file in the same pull request. Detail
belongs in an issue, not here (600 words at most).

## Next batches (ADR 0034)

- [ ] **The site:** the landing (the hero stays), the registry as the
  catalog only, the docs in two paths (Use widgets, Build widgets), no
  external widget anywhere on the site.
- [ ] **CI without waiting runs:** `release.yml` and `publish.yml`
  launched by the maintainer at a reviewed commit; no Version Packages
  pull request; one required check; one on-demand `real-grist.yml`; the
  `legacy` build target retired. Then the maintainer's settings (required
  check, Dependabot security updates off, the bypass, failure
  notifications).
- [ ] **`pnpm status`:** a session's first view of the repository (runs on
  `main`, pull requests, issues, unreleased widgets, `pnpm audit`), shown
  by a SessionStart hook; the pull request template (Problem, Change,
  Verification, Tests kept, `Closes #n`).
- [ ] **The docs' diet:** the operations docs to about 4,000 words, each
  skill under 600, `widgets/AGENTS.md` to 700; the word budgets checked by
  `check-agents-md.mjs`; the process records to `docs/history/`; the
  guardrails' classifier and the publication check removed; `upkeep.md`
  and `catalog-upgrade` no longer wait for a Dependabot pull request, and
  keep what its ignore list said (eslint's majors by hand while
  `eslint-config-next` holds `apps/www` on eslint 9).
- [ ] **A first release on the new cycle,** launched by the maintainer,
  then a short look back.

## Waiting on the maintainer

- [ ] Mermaid diagram 0.1.0 shipped elkjs without its notice
  ([ADR 0015](./docs/decisions/0015-widget-licences.md)): withdraw
  `/widgets/mermaid-diagram/0.1.0/` or add the licence beside it.
- [ ] The OpenSSF Best Practices questionnaire (project 18069); the
  deepmerge alert dismissed if still open (dev only, no fix).
- [ ] A hosted Grist account and its API key, for a smoke run on
  docs.getgrist.com.
- [ ] The six reference widgets onto 0.9.0, with cross-spawn 7.1.2 and
  minimatch 11.0.10: paused by the maintainer on 2026-12-13.

## Product

- [ ] **`w.mappings` spells Grist's `null`:** add `| null` to
  `GristWidgetColumnMap`, with the API report, and one `basesOf` helper.
- [ ] **A fresh install in the real-Grist check:** no mapping, no options,
  nothing linked; the mapping screen, then the widget once mapped in
  Grist's own panel, and "Open configuration" clicked as a person does.
- [ ] **The SDK's Settings view across the catalog:** Chart builder, Mail
  merge, Document template and File uploader, a patch each.
- [ ] **Linking in the emulator and by mode:** `createGristEmulator({ linking })`,
  and `requiredLinking` depending on the widget's options.
- [ ] **Attachments on the static demo pages** (grist-static serves none).
- [ ] **The catalog declares `languages: ["en", "fr"]`**.
- [ ] **"Report a problem" clicked once inside Grist** on a `/dev/` page.
- [ ] **The template's CSP and standard criteria,** with a pinned plugin
  API.
- [ ] **Hosting that holds at 100 widgets**
  ([ADR 0025](./docs/decisions/0025-widget-hosting-growth.md), proposed).
- [ ] **Three budgets raised for now:** Map 410 KB, Kanban 150, Chart
  builder 255; trim them.
- [ ] **Gantt's scroll to today made deterministic,** so the comparison
  with its last release reads unchanged.
- [ ] **The `@types/react` overrides kept equal to the catalog** by a check.
- [ ] **The site's origin checked:** `vars.SITE_URL` must be an `https://`
  origin.
- [ ] **Back to `ubuntu-latest`** once actions/runner-images#15501 is
  closed (the jobs installing Playwright's system deps are on 24.04).
- [ ] **A rollback runbook** for a bad release on `/v<major>/`.
- [ ] **Install from `/v<major>/` only,** said where people install.
- [ ] **M7:** bring the remaining widgets home (REST enrichment, Ask AI,
  Scan with AI), then archive awesome-grist-widgets.

## Later

- 1.0.0: the API report's baseline reset, deprecate-first in force.
- More catalog widgets, from issues and `catalog/roadmap.md`.
- More languages, a screen-reader pass, secrets guidance, an error-message pass.
