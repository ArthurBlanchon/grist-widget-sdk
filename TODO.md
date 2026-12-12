# TODO

The one list of work left, in order. Work starts from the maintainer's
brief in a conversation, which picks what to take (`AGENTS.md`). Each item
says why it matters and when it is done. Finished work leaves this file: its record is the merged PR, the
changelog and, for larger efforts, the plans in [`docs/history/`](./docs/history/).

The reasoning behind 0.4.0, and what it left for later, is the
[architecture review of 2026-11-09](./docs/history/2026-11-09-architecture-review.md).

## 0. Waiting on the maintainer

- **This repository's settings:** the deepmerge alert dismissed (dev-only,
  no fix), if it is still open.
- **Mermaid diagram 0.1.0 shipped elkjs (EPL-2.0 or GPL-3.0) without its
  notice** ([ADR 0015](./docs/decisions/0015-widget-licences.md)). 0.2.0
  replaces it on `/v0/`; `/widgets/mermaid-diagram/0.1.0/` still serves it.
  Either withdraw that version from `widgets-dist`, or add elkjs's licence
  next to it: both are direct pushes to `widgets-dist`, the maintainer's.
- **OpenSSF Scorecard, what only the maintainer can do** (the workflow
  fixes and the property tests are in the repository):
  - the OpenSSF Best Practices badge (CII-Best-Practices):
    <https://www.bestpractices.dev>, sign in with GitHub, answer the
    questionnaire; "passing" is in reach with what `SECURITY.md`, CI and
    the changesets already do;
  - Code-Review and Branch-Protection stay low while every change is
    authored and merged by the same account, agents included. ADR 0028's
    step 2 (the agents' own identity, pinned checks, no bypass) raises
    Branch-Protection in part, without a required approval on `main`;
    Code-Review stays partial by design, since delivery merges with no
    approval (npm-facing code too, ADR 0030);
  - Maintained rises on its own once the repository is 90 days old.
- **What the setup still has to do**
  ([maintainer-setup.md](./docs/operations/maintainer-setup.md), "What is
  left"): whether a branch can carry a fork's workflow, and optionally
  the owner account's activity issue. Everything else in it was in place
  on 2026-12-12, `main`'s ruleset last (checked on #227).
- **A hosted Grist account for the live checks, and its Grist API key**
  (section 1, "After each publication, the live checks").

## 1. The publication, then continuous delivery

The process is settled (2026-12-12): no new rule or record along the way,
only for an incident that calls for it or on the maintainer's brief
(`AGENTS.md`, operating contract 6).

- [ ] **The publication's portability** ([ADR 0031](./docs/decisions/0031-publication.md),
  part 5, on the maintainer's go): the production and dev URLs as
  repository variables, and the headers translated in `site-deploy.md`
  for another host.
- [ ] **The `legacy` build target retired** (`scripts/site/targets.mjs`,
  `scripts/build-site.mjs`): no host builds with `SITE_TARGET` unset any
  more, so a build without it could be the `dev` target, and the waits
  for a release on `main` go. It changes what builds: a warning, with its
  review.
- [ ] **`publish.yml`'s `plan` reads a failed `git show HEAD^1:…` as
  `none`** (the first publication's release review, nit 7): in its sparse,
  `blob:none` checkout, a read that fails makes any push touching
  `apps/www/package.json` (a Dependabot bump) wait on `publication`, where
  `publication-check` then refuses it. Safe, but an approval asked for
  nothing: fail the step on a failed read, and keep `none` for a file
  that isn't there.
- [ ] **After each publication, the live checks** (ADR 0028, step 5): site
  headers, hosted Grist, the template canary, the revert's pull request
  opened on a confirmed failure, and the digest.
- [ ] **Back to `ubuntu-latest` once [actions/runner-images#15501](https://github.com/actions/runner-images/issues/15501)
  is closed:** some `ubuntu-26.04` runners have an empty `ubuntu.sources`,
  so the jobs that run `playwright install --with-deps` are on
  `ubuntu-24.04` (`ci.yml`'s `widgets`, `real-widgets.yml`'s `widget` and
  `ref-read`, `widgets-latest-grist.yml`'s `e2e`, the template's `ci.yml`
  `grist`). Done when they are back on `ubuntu-latest` (the maintainer's
  go: it changes `.github/` and the template's workflows, with a
  changeset for the template) and pass there.

## 2. The plan to 0.8.0: the production-grade AI widget factory

From the [plan to 0.8.0](./docs/planning/2026-11-15-plan-0.8.md) §4, in
its order: M5, then M7 (M1 to M4 and M6 are done).
Each item is one pull request; the plan says when each milestone is done.

- [ ] **Attachments on the static demo pages.** grist-static serves no
  attachment, so the demo pages of Attachment viewer, File uploader and
  Signature pad open with their attachments cells empty (`pnpm demo` and
  the real-Grist check have the files). Done when grist-static serves them,
  or the demo page hands them to it.
- [ ] **M5. The loop, from issue to release.** Left: three real issues
  from report to release through the skills, with only the maintainer's
  approvals (the plan's "done when"), each started by the maintainer's
  brief. Done: the four issue forms, no blank issues, the labels from the
  catalog, the six skills (`triage-issue`, `fix-issue`, `new-widget`,
  `catalog-upgrade`, `release-widgets`, `sota-review`), what agents do to
  issues ([ADR 0020](./docs/decisions/0020-agents-on-issues.md)), the
  upkeep runs ([upkeep](./docs/operations/upkeep.md)). Every released
  widget links `widget-bug.yml`, so its file name and its `widget` and
  `version` ids stay (ADR 0019).
- [ ] **M7. Bring the widgets home, then retire.** Wave 3 (REST
  enrichment, Ask AI, Scan with AI) after M1–M4; awesome-grist-widgets
  absorbed and archived, `REGISTRY_URL` of the real-widgets job pointed at
  its new home. The six reference repositories stay for now, as the
  external widgets of record: the maintainer's decision of 2026-11-28
  ([ADR 0026](./docs/decisions/0026-one-maintenance-model.md), decision 5,
  setting aside [ADR 0011](./docs/decisions/0011-reference-widgets-retired.md)'s
  deletion).
- [ ] **The Map is at 398 KB of its 400 KB budget** since maplibre-gl 6.19
  (it brought in `zustand`, +3 KB, #156). 6.20 crosses it (401.5 KB gzip,
  402.6 with 6.21, #216 and #237's CI): `pnpm-workspace.yaml` holds it on
  `~6.19.0`. Decide the budget, or what to trim, then take MapLibre in a
  pull request of its own.
- [ ] **next 16.5 and fumadocs 16.19.10 wait,** left out of #237:
  - the `guardrails` check blocks `sharp@0.35.6` ("doesn't declare
    @types/node"): sharp declares it only in `peerDependenciesMeta`, as an
    optional peer, which `checkRegistry` (`scripts/guardrails/deps.mjs`)
    doesn't read. Fix the check in a pull request of its own (a warning);
  - `fumadocs-ui` is an `npm:` alias (`@fumadocs/base-ui`), which must
    move with `fumadocs-core` (an exact peer): moving it is a block, the
    maintainer's go and approving review.
- [ ] **recharts 3.11 adds 16 KB gzip to the Chart builder** (227 to 243 KB,
  over its 240 KB budget), measured on 2026-11-29 with nothing else changed.
  `pnpm-workspace.yaml` holds it on `~3.10.1`. Find what 3.11 pulls in (a
  new default import, a lost tree-shake), then take it, with a budget change
  if the weight is worth it, or keep the hold and say why.
- [ ] **The catalog's widgets declare `languages: ["en", "fr"]`** once the
  SDK release with it is out ([ADR 0021](./docs/decisions/0021-chrome-language.md)),
  so their chrome matches their messages: a patch release of each.
- [ ] **One click on "Report a problem" inside Grist** on `/widgets/<slug>/dev/`
  before the next widget release: whether Grist's iframe sandbox lets the
  link open its tab. Done when checked, or the link works around it.
- [ ] **The real-Grist check's dark frame changes size** on a build that
  didn't change: `dark: resized 421×737 → 421×773`, seen on bulk-editor,
  attachment-viewer and kanban-board (#172, #176, #178), each `unchanged`
  on a re-run then; since 2026-12-10 on attachment-viewer in every run
  (#203 to #223), ones that change no widget included. The frame is sized by Grist's layout after the
  reload into dark mode: wait for that layout to settle before the
  screenshot, so a resize means a change.
- [ ] **cross-spawn 7.1.2 and minimatch 11.0.10 in the six reference
  widgets:** their committed lockfiles still hold cross-spawn 7.0.6
  (GHSA-ghv9-86vm-4v8m, critical on Windows), minimatch 11.0.9
  (GHSA-3924-r96c-gp9w, low) and, through eslint's `^10.2.5`, minimatch
  10.2.5 or 10.2.6, below the root's floor; dev tooling only. With their
  move onto 0.9.0: `pnpm update cross-spawn` in each, and the root's
  minimatch override in each widget's `pnpm-workspace.yaml`
  (`"minimatch@>=7.0.0 <11.0.10": ^11.0.10`), since no update within
  eslint's range reaches it. New scaffolds already resolve cross-spawn
  7.1.2: the template ships no lockfile, so it needs no override.
- [ ] **The six reference widgets onto 0.9.0** (`upgrade-reference-widgets`,
  now `create-grist-widget update`): from 2026-12-10, once 0.9.0 is past
  the 7-day age their `pnpm-workspace.yaml` enforces.
- [ ] **The `@types/react` overrides drift from the catalog** with each
  Dependabot bump: Dependabot moves the catalog and the manifests, never
  `overrides`, so the lockfile stays behind with CI green (#182, #191).
  `catalog:` is refused in this workspace's overrides
  (`ERR_PNPM_CATALOG_IN_OVERRIDES`): a check in `scripts/ci/` that fails
  when they differ, on the maintainer's go (it touches `scripts/`).
- [ ] **Gantt's comparison with its last release reads ~0.2 % changed** on
  an identical build (the timeline scrolls to "today" on mount, by layout
  timing): make that scroll deterministic in the next Gantt change, so
  `--baseline` reads "unchanged" for it as for the 15 others.
- [ ] **`w.mappings` spells Grist's `null`**: Grist, and the emulator since
  #111, send `null` for an unmapped column, which `GristWidgetColumnMap`
  (`string | string[] | undefined`) doesn't allow. Add `| null`, with the API
  report, and split a declared type into its bases in one helper (`basesOf`,
  used in four places). Done when the type and the helper land.
- [ ] **The template's Content Security Policy and standard criteria**
  (the plan put them in 0.8.0; ADR 0024 moves them): a scaffold meets the
  catalog's bar (ADR 0016, ADR 0018). A policy without `unsafe-eval` needs
  a production plugin API: docs.getgrist.com's is a development build that
  runs `eval` (ADR 0016's amendment), so the scaffold would ship a pinned
  copy as the catalog does. Done with M7, or earlier on the train.

- [ ] **Linking in the emulator, and by mode:** the emulator reports no
  `linking`, so a widget's test can't open it unlinked
  (`createGristEmulator({ linking })` would); and `requiredLinking` is one
  value for every mode, so a widget whose viewer mode needs the selected
  row and whose gallery mode doesn't (Attachment viewer, Document
  template, Mermaid diagram) declares none. Done when a test can open a
  widget unlinked and a declaration can depend on its options.

- [ ] **Hosting that holds at 100 widgets** ([ADR 0025](./docs/decisions/0025-widget-hosting-growth.md),
  proposed). After one week the site is about 230 MB: grist-static
  89 MB in 1,501 files, `widgets-dist` 131.5 MB in 1,899 files for 16
  widgets, every release repeating its fonts and Grist's plugin API. At
  100 widgets released monthly, GitHub Pages' 1 GB and Cloudflare's
  20,000 files are about a year away (`scripts/site/budget.mjs` warns at
  60 %). Done when the ADR is decided and applied, and the budget's trend
  is in the site-deploy runbook. With it, the option to investigate:
  grist-static from a CDN instead of its 1,501 files.
- [ ] **A fresh install in the real-Grist check.** `--standard` opens each
  widget with its columns already mapped through the API, its options set
  and, until #122, its section linked: kinder than a person adding it to a
  page. Two of this week's production bugs hid there (the plugin API's
  `eval`, the false linking alert). Add a scenario per widget: no mapping,
  no options, linked to nothing; it renders the SDK's mapping screen and no
  error, then works once mapped through Grist's own panel.
- [ ] **A weekly smoke run on hosted Grist** (docs.getgrist.com): the
  pinned Docker image is not the service most people use (its iframe
  sandbox, its plugin API, "Report a problem" opening a tab). Each
  widget's `/dev/` in a test document of a dedicated account. Needs the
  maintainer: the account, and its API key as an environment secret.
- [ ] **Grist's own UI flows in the check:** mapping a column in the
  creator panel, and "Open configuration" (`hasCustomOptions`), clicked as
  a person does. Checked by hand for the Gantt on 2026-11-22 only.
- [ ] **The SDK's Settings view across the catalog.** The Gantt (0.4.5)
  exports `Settings`, and `mountGristWidget()` draws the full-panel view,
  with Grist's Save reminder (`optionsDraft`). The Kanban board (0.9.0)
  exports one for its column limits; its column order and collapsed columns
  stay on the board. Chart builder, Mail merge, Document template and File
  uploader write options too: their settings move into an exported
  `Settings`, a patch each. What is a
  setting for everyone moves there; what only changes the view for now
  (a chart's type, a zoom) stays in the toolbar, in React state.
- [ ] **A rollback runbook.** A bad release on `/v<major>/` can only be
  replaced by a new one, and releases are monthly. Write the emergency
  path in `docs/operations/site-deploy.md`: an immediate revert release
  through `release-widgets`, and whether the channel may point back at the
  previous version meanwhile (a direct push to `widgets-dist`: the
  maintainer's).
- [ ] **Install from `/v<major>/` only, said where people install.** A
  release pins Grist's plugin API (ADR 0016): if Grist ever changes its
  protocol, the weekly latest-Grist run sees it and a new release fixes the
  channel, never a pinned `/<version>/`. The catalog pages and the
  install docs say to use the channel, and why.
- [ ] **The tests pruned to the keep bar** ([ADR 0032](./docs/decisions/0032-tests-keep-bar.md),
  [testing.md](./docs/operations/testing.md)), on the maintainer's brief,
  one area per pull request (the SDK, the CLI, the catalog widgets, the
  scripts): each test removed or folded says why it fails the keep bar,
  and a widget's criterion left with no test says so in its spec, with
  its proof. Done when every area has had its pass.

## 3. After 0.8.0

- **1.0.0:** the API report's baseline reset, the deprecate-first rule in
  force, the `emulator` entry's unexported implementation types settled.
  The catalog takes it in the pull request that makes it.
- **The size check** at 30 widgets, then at 60 (CI time, the site's size,
  the maintainer's time; the shared runtime past 40 % of the budget).
- **More catalog widgets,** from issues and `catalog/roadmap.md`'s "Later".
- **More languages than English and French:** Grist ships about twenty;
  the chrome follows a widget's `languages` (ADR 0021), the catalog's
  dictionaries would take contributed ones.
- **A screen-reader pass** on each category, beyond axe and the keyboard
  path (in `sota-review`).
- **The vendored kibo-ui Gantt** now differs from upstream (the day
  header draws only the months near the view): an upstream update is a
  merge by hand, noted in `widgets/_shared/kibo-ui/`.

## 4. Later, if they still matter

From the earlier backlog (`docs/history/TASKS.md`, `docs/history/2026-08-09-execution-plan.md`),
kept only where still relevant after the 0.4.0 review:

- **Secrets guidance** (old batch K): widget options are not a secrets
  store; document what to do instead.
- **Landing page with a live widget** (old batch N): a catalog
  widget's `/widgets/<slug>/demo/`, embedded.
- **Error-message pass** (task-053): every thrown error names its function
  and gives a one-line hint.

Dropped with the review: the replica-format tasks (030–034), the
playground tasks (040–041), the emulator parity audit (013, now the weekly
real-Grist run), the open-questions sweep (050) and `MIGRATION.md` (054,
the changesets carry it).
