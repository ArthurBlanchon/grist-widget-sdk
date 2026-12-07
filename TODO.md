# TODO

The one list of work left, in order. Each item says why it matters and when
it is done. Finished work leaves this file: its record is the merged PR, the
changelog and, for larger efforts, the plans in [`docs/history/`](./docs/history/).

The reasoning behind 0.4.0, and what it left for later, is the
[architecture review of 2026-11-09](./docs/history/2026-11-09-architecture-review.md).

## 0. Waiting on the maintainer

- **This repository's settings:** private vulnerability reporting on; the
  deepmerge alert dismissed (dev-only, no fix).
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
- **A new widget's lines in `.github/CODEOWNERS`** (the maintainer's go:
  `.claude/skills/new-widget` and `widgets/AGENTS.md`): say that a new
  widget's first pull request adds its `src/`, `SPEC.md` and
  `package.json` there with no owner, as a new test of guarded code adds
  its own with the maintainer's, or `codeowners.test.mjs` fails.
- **Continuous delivery, the maintainer's setup** ([ADR 0028](./docs/decisions/0028-continuous-delivery.md),
  as [ADR 0029](./docs/decisions/0029-releases-on-demand.md) amends it:
  releases on the maintainer's decision, no model in CI). Each item at the
  step that needs it (section 1):
  1. the owner account's tokens revoked from every agent surface (cloud
     sessions, local Claude Code, browser and computer-use agents, the
     claude.ai GitHub integration), and an identity of the agents' own
     with `write` access, without the `workflows`, `administration`,
     `secrets`, `variables` or `environments` permission. The identity
     (`ai-agent-b`) exists and the cloud sessions use it, but they push
     through the Claude GitHub App, which holds `workflows`: until they
     push without it (or the repository moves to an organization), a
     forged check stays possible, and ADR 0012's go governs what only the
     check guards ([guardrails.md, "A forged check"](./docs/operations/guardrails.md#what-the-checks-cant-stop));
  2. no GitHub App (the maintainer's direction of 2026-12-06): the
     `widgets-dist` deploy key in its environment, for `main` only, with the
     maintainer as its required reviewer once the item of section 1 below
     is merged, not before (step 3 of
     [the guardrails' setup](./docs/operations/guardrails.md#the-maintainers-setup); ADR 0030);
     no model's API key (ADR 0029);
  3. the rulesets: `main` with `gate`, `guardrails-main` and `tests-main`
     from GitHub Actions, the code owner's review (every path that is a
     guardrail by its path, `.github/CODEOWNERS`),
     no bypass actor; `widgets-dist` and `gh-pages`
     pushed by that deploy key only (step 2 there:
     `scripts/guardrails/rulesets.mjs main | branches` writes them);
  4. a second Cloudflare Pages project for `/dev/`, and the deploy token
     for the released tree built in Actions;
  5. a hosted Grist account for the live checks, and its Grist API key.

  The `npm` and `widgets` environments keep the maintainer as their
  reviewer, for good: approving them is the release (ADR 0029).

## 1. The release train, then continuous delivery

- [ ] **Each release built from the tree its review read** ([ADR 0030](./docs/decisions/0030-process-and-releases.md),
  Consequences; the maintainer's go, it changes `scripts/`):
  `release-check` refuses unless `$GITHUB_SHA` is the commit that first
  declares the version, or holds the same tree under `widgets/<slug>`,
  `widgets/_shared`, `packages/core` and the lockfile; `release-plan`
  publishes only from the Version Packages merge commit. Until then, the
  maintainer approves `widgets-dist` and `npm` only for the run of the
  release's own merge commit.
- [ ] **`widgets-dist` named only for a run that releases something**
  ([ADR 0030](./docs/decisions/0030-process-and-releases.md), Consequences;
  the maintainer's go, it changes `.github/`): in `deploy-apps.yml`,
  `release-widgets` runs only when `release-build` archived a version or a
  demo, and `build` runs when it was skipped
  (`if: always() && needs.release-widgets.result != 'failure'`). The
  maintainer then becomes the environment's required reviewer without
  holding every deploy of the site.
- [ ] **A demo accepted only for a widget the run releases** (ADR 0030,
  Consequences; the maintainer's go, it changes `scripts/`):
  `release-check` refuses a demo for a widget whose version the run
  doesn't release, so code merged unread can't replace a released demo.
- [ ] **Releases built without the Actions cache** (ADR 0030,
  Consequences; the maintainer's go, it changes `.github/`): drop
  `cache: pnpm` from `release.yml`'s `publish-build` and `deploy-apps.yml`'s
  `release-build`, so what code on `main` writes to the cache can't reach a
  release.
- [ ] **No page without the policy in a widget's build** (ADR 0016,
  ADR 0030; the maintainer's go, it changes `widgets/_shared/`'s checks or
  `scripts/`): `check-widgets` and `release-check` refuse any HTML, SVG or
  XML document other than `index.html` in a widget's build, or the site
  sets a CSP header for `/widgets/:slug/:folder/*`.
- [ ] **A major of a build or check dependency told apart by the check**
  (ADR 0030, decision 4; the maintainer's go): `deps.mjs` reports a major
  move as a guardrail in `devDependencies`, the root's and `apps/www`'s
  manifests, and `catalog:` entries used as one.
- [ ] **The widget release train** ([ADR 0027](./docs/decisions/0027-widget-release-train.md)),
  once accepted, in its order, each on the maintainer's go. The npm
  packages and the catalog are released apart: approving one releases
  nothing of the other ([ADR 0029](./docs/decisions/0029-releases-on-demand.md)):
  1. one pull request for decisions 1 to 5, since the widgets in changesets
     without the new release job would raise each version twice:
     - changesets for the widgets (`privatePackages`, `www` and `_shared`
       ignored, the SDK and `_shared` as development dependencies,
       changelogs in the catalog's form);
     - `check-widgets` requiring a changeset, a major for a breaking
       declaration, and no `version` change outside the Version Packages
       pull request;
     - `release.yml`: the train-time changesets and the per-widget summary;
       `unreleased-widgets` removed;
     - `release-widgets` in its own workflow and the `widgets` environment,
       built from the approved head with that commit recorded, both
       deploys started after it; `/dev/` built apart, released copies
       checked, unreleased versions left out;
  2. the hook refusing deployment approvals;
  3. `AGENTS.md`, `widgets/AGENTS.md`, `releasing.md` and the skills, and
     the amended records' statuses.

  The `widgets` environment and its Cloudflare deploy hook are the
  maintainer's. Done when a train has shipped a widget through it. Until
  then, ADR 0012 and today's release job hold as written.
- [ ] **Continuous delivery** ([ADR 0028](./docs/decisions/0028-continuous-delivery.md)
  as [ADR 0029](./docs/decisions/0029-releases-on-demand.md) amends it),
  step by step, each only after the one before and after the maintainer's
  setup it needs (section 0):
  1. credentials apart from merged code: done (builds without credentials,
     pushes and publishes that install nothing, held by
     `scripts/ci/credential-jobs.test.mjs`). Left for later steps: the
     Cloudflare build still runs merged code in the same process as its
     routing check (step 4), and a widget's demo document isn't tied to
     its commit (step 3);
  2. the `guardrails` and `tests` checks, reported by GitHub Actions with
     no App and no privileged trigger: run on the pull request and on a
     review, what they run held by CODEOWNERS' review,
     delivery listed by author, path and content (dependencies by
     registry, integrity and age), versions only in the Version Packages
     pull request, `widgets-dist` pushed only by the release job's deploy
     key. The code is in
     [`docs/operations/guardrails.md`](./docs/operations/guardrails.md)'s
     workflows and scripts; done once the maintainer's setup (section 0,
     items 1 to 3) is in place, a guardrail pull request has merged on an
     approval instead of a go, and `AGENTS.md`'s "Who merges what" says
     so (guardrails and releases by the maintainer's approval in GitHub;
     ADR 0029, decision 4, and ADR 0030);
  3. ADR 0027's train (the item above), npm and the catalog released
     apart, checked as built and shipped as checked (reproducible from its
     commit, the checks on the artifact built from its head, that artifact
     published by run ID and digest), then `releasing.md`, the
     `release-train` and `release-widgets` skills and `upkeep.md` for the
     train's mechanics. The release review already applies
     (`independent-review.md`, #201);
  4. the isolation: `/dev/` and `/template-preview/` on their own origin,
     the released tree built in
     Actions (the routing-file check then out of the build's own process,
     which a widget's Vite config can outlive), `check-widgets` refusing
     `@plugin`/`@config`. npm-facing code is already delivery (ADR 0030):
     the isolation removes two of the risks that record accepts until
     then (`/dev/` on the released widgets' origin, the site's build
     placing the released copies), so it comes next once step 2 is set up;
  5. after each release, the live checks (site headers, hosted Grist, the
     template canary), the revert release's pull request opened on a
     confirmed failure, and the digest.

  Done when a change has gone from issue to release with only the
  maintainer's release approval.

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
  approvals (the plan's "done when"), and the scheduled runs set up as
  tasks. Done: the four issue forms, no blank issues, the labels from the
  catalog, the six skills (`triage-issue`, `fix-issue`, `new-widget`,
  `catalog-upgrade`, `release-widgets`, `sota-review`), what agents do to
  issues ([ADR 0020](./docs/decisions/0020-agents-on-issues.md)), the
  upkeep schedule ([upkeep](./docs/operations/upkeep.md)). Every released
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
  (it brought in `zustand`, +3 KB, #156). The next MapLibre minor will
  likely cross it: decide the budget, or what to trim, before it does.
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
- [ ] **The real-Grist check's dark frame sometimes changes size** on a
  build that didn't change: `dark: resized 421×737 → 421×773`, seen on
  bulk-editor, attachment-viewer and kanban-board (#172, #176, #178), each
  `unchanged` on a re-run. The frame is sized by Grist's layout after the
  reload into dark mode: wait for that layout to settle before the
  screenshot, so a resize means a change.
- [ ] **cross-spawn 7.1.2 in the six reference widgets:** their committed
  lockfiles still hold 7.0.6 (GHSA-ghv9-86vm-4v8m, critical on Windows; dev
  tooling only). Refresh it in each lockfile (`pnpm update cross-spawn`)
  with their move onto 0.9.0. New scaffolds already resolve 7.1.2: the
  template ships no lockfile, so it needs no override.
- [ ] **minimatch 11.0.10 against GHSA-3924-r96c-gp9w** (low, eslint's
  tree): installable from 2026-12-07 19:39 UTC, past the 7-day
  `minimumReleaseAge`.
  Raise the existing override to `"minimatch@>=7.0.0 <11.0.10": ^11.0.10`,
  on the maintainer's go (a security fix in `pnpm-workspace.yaml`).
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
- [ ] **The weekly upkeep without a go each week,** once M5 has run: the
  catalog's dependency versions live in `pnpm-workspace.yaml`, so each
  green `catalog-upgrade` waits for the maintainer (ADR 0012). Propose an
  amendment: the agent merges a catalog patch or minor update when it is
  green and compared with the last releases.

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
