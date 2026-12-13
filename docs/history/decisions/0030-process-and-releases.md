# 0030. The maintainer approves the releases and the repository's process; agents merge the rest

- **Status:** superseded by [0034](../../decisions/0034-the-solo-factory.md) (2026-12-13); before that, accepted on its merge, on the maintainer's go on #203;
  amended by the pull request that builds each release from the tree its
  review read, on its merge, which needs the maintainer's go: the risk of
  a release built from a later push's tree is closed (`release-check`,
  `release-plan`), and the ban on auto-merge into `main` lifts, except while a release
  waits to be released (`AGENTS.md`'s freeze); amended by the pull request
  that builds the releases without the Actions cache, on its merge, which
  needs the maintainer's go: `publish-build` and `release-build` restore
  nothing from it, so the Actions cache's risk is closed; amended by the
  pull request that refuses a page with no policy in a widget's build, on
  its merge, which needs the maintainer's go: `check-widgets --sizes` and
  `release-check` refuse anything in a widget's build but its `index.html`
  and the types a build ships (scripts, styles, fonts, raster images, data
  and text), so a catalog widget's build no longer emits a page with no
  policy (the rest of the `/dev/` risk stays until decision 9's isolation);
  amended by the pull request that tells a major of what builds or checks
  apart in the `guardrails` check, on its merge: the check reports that
  major as a warning (`scripts/guardrails/deps.mjs`, ADR 0031), so decision 4's one line resting on
  `AGENTS.md` alone, and decision 2's "doesn't tell that major apart yet",
  no longer hold; amended by the pull request that takes a run's line in
  the upkeep log out of the warnings, on its merge, on the maintainer's
  request of 2026-12-12: of decision 1's `docs/operations/`, a change that
  only adds runs' lines to `upkeep-log.md` (whole items, dated, above its
  first line) is delivery. A line is history and tells no agent what to
  do. The risk accepted: a mistaken line can make a run look done, until
  the next run's line corrects it;
  amended by [ADR 0031](./0031-publication.md), in force since the first
  publication (#223, 2026-12-12): what it guards by path is a warning an
  agent merges after an independent review, apart from a weakened install
  defence; the maintainer's control is their approval of each publication
  and npm release; amended by the pull request that consolidates the
  rules with ADR 0031's part 4 (#226), on its merge, on the maintainer's
  decision of 2026-12-12 ("Les travaux commence toujours simplement par un
  message/brief de ma part dans une conversation"): work, the upkeep
  included, starts from the maintainer's brief in a conversation, and no
  scheduled task starts any (`AGENTS.md`, operating contract 1;
  `upkeep.md`); the process is settled, so a new rule or record comes only
  from an incident that calls for it or from their brief (operating
  contract 6); and a full independent review runs on the session's model
  for a change to code, on Sonnet for Markdown alone, the verification
  review on Sonnet at medium effort (`independent-review.md`). The risk
  accepted: an upkeep the maintainer doesn't ask for doesn't run, and
  `TODO.md` holds what waits for their brief
- **Date:** 2026-12-06
- **Amends:**
  - [ADR 0012](./0012-merge-authority.md): its table becomes the one in
    `AGENTS.md` below;
  - [ADR 0028](./0028-continuous-delivery.md), decision 3: the list of
    delivery grows by what decision 2 below gives the agents;
  - [ADR 0029](./0029-releases-on-demand.md), decision 4 and its step 4:
    npm-facing code is delivery now, not once `/dev/` is isolated;
  - [ADR 0017](../../decisions/0017-widget-options-version.md) and
    [ADR 0027](./0027-widget-release-train.md) (its "what an agent
    merges"): a `migrate` that reads options differently, a raised access
    or a breaking change merges as the agents' (decision 2), and its
    release review names it. A widget's Content Security Policy, where it
    is placed and what its spec's `csp:` allows, stays the maintainer's
    (decision 1; [ADR 0016](../../decisions/0016-widget-csp.md) unchanged).

## Context

The maintainer, on 2026-12-06: "je ne veux valider que les publications
d'une nouvelle version du SDK ou de la CLI vers NPM et les nouvelles
versions des widgets en prod", then "les agents peuvent tout modifier sauf
ce qui met en jeu la sécurité des process du repo qui mérite une
validation de ma part". The site (`gristwidgets.com` and its GitHub Pages
copy) deploys without them.

Two facts make that possible:

- **Every release is theirs** ([ADR 0029](./0029-releases-on-demand.md),
  decision 1). Code merged into `main` reaches npm, or the people who use a
  catalog widget, only through a release they approve, apart from the
  paths "Consequences" names until `/dev/` and the site are built apart.
- **Every release is reviewed as a whole first** (ADR 0029, decision 3, in
  force since #201). A session that wrote none of it reads everything the
  release ships since the last one, SDK included, and the maintainer reads
  that review before approving.

What can't wait for a release is what decides how the repository works:
who may merge, what CI, the checks, a release or a deploy runs, what agents
are told. A change there takes effect at its merge, and could disable the
very approval the releases rest on.

## Decision

1. **The maintainer's, by their approval** (their go, then from ADR 0028's
   step 2 their approving review in GitHub):
   - **releases:** a catalog widget's version declared or changed, and
     the Version Packages pull request;
   - **who merges and what runs:** `.github/` (workflows, `CODEOWNERS`,
     `guardrails.json`, Dependabot), `scripts/`, `.githooks/`,
     `turbo.json`, the root `package.json`'s scripts and
     `pnpm-workspace.yaml`'s settings, and the package manager's
     configuration;
   - **a widget's Content Security Policy:** where it is placed, its
     `index.html` and `public/` (ADR 0016: the build puts the policy into
     `index.html`, and a page in `public/` ships without it), and the
     template's; and what it allows, its spec's `csp:`, until ADR 0028's
     decision 9 isolates `/dev/`. It protects the released widgets
     themselves: what a released version may reach, for a widget whose
     policy names its hosts. Where it already allows any host (`grist`'s
     `connect-src`, an `https:` source), a new data flow in `src/` stays
     delivery, and only the release review reads it. It doesn't bound
     `/dev/`, whose code can send out what it reads whatever the policy
     ("Consequences");
   - **what builds, checks, packs or deploys:** every `*.config.*` file,
     `tsconfig*.json` and Vitest workspace, and what a configuration
     names by its path (a test run's setup file), wherever it is (a tool looks
     one up from its files' own directory, so a new one in a widget's
     `src/` would reconfigure it), the packages' `scripts/` and TypeScript
     and lint configuration,
     `widgets/_shared/`'s build and check files, the site's code
     (`apps/www/` outside `content/`: it runs in the build that places the
     released widgets, until ADR 0028's decision 9 builds them apart), and
     every module these and `scripts/` import by a relative path, as
     written, wherever it is (today the
     CLI's `check`, `deploy`, `demo`, `demo-page`, `grist-local` and
     `help`), with the tests that exercise them;
   - **what agents are told:** `AGENTS.md` and `CLAUDE.md` anywhere,
     `.claude/`, `docs/decisions/`, `docs/operations/`;
   - **security:** a security fix, an advisory, `SECURITY.md`;
   - **anything new outside the list in decision 2**, a new package or
     widget included (its manifest's install scripts run in CI).
2. **The agents', once green:**
   - **npm-facing code:** the SDK's and the CLI's `src/`, `bin/`, `tests/`,
     README and API report (`packages/core/api/`'s `*.api.md` and
     `reference.json`), and the template's `src/` and README, with the
     changeset each adds (`.changeset/*.md`; a changeset changed or
     removed stays the maintainer's). Their
     manifests outside a dependency's range, their TypeScript configuration
     (`packages/core/tsconfig/`, the template's `tsconfig*.json`), the
     template's other files, and a package `main` doesn't have yet stay
     guarded. Every CLI module that no script, configuration file or the
     site's code imports leaves the guardrails with it, the security ones
     included: `protect`, `age-exceptions`, `release-check`,
     `verify-release`, `release`, `upgrade`, `update`, `package-manager`,
     `protection-check`, and the `bin/` entries `create-grist-widget` and
     `grist-widget-deploy`. They run in widget owners' repositories, with
     an admin `gh` token (`protect`) or a write token (the deploy,
     `protection-check`), and reach them only through an npm release;
   - **the catalog widgets:** their `src/` and spec (its criteria kept,
     ADR 0020; its `csp:` kept, decision 1), whether the change is
     breaking, raises access or reads options differently. It ships only
     in a release, whose review names such a change and the version it
     calls for;
   - **`widgets/_shared/`** outside its build and check files;
   - **the site's pages** (`apps/www/content/`), `docs/` outside
     `decisions/` and `operations/`, `catalog/`, and a done item leaving
     `TODO.md`;
   - **dependency updates,** within what the `guardrails` check allows:
     an existing direct dependency's range moved, every package the
     lockfile adds or changes from the registry with its integrity, and
     older than ADR 0006's age. Any amount for what ships in a widget or a
     package; a major of what builds or checks needs the go: whatever runs
     when building, checking or packing, by its role and whatever field
     lists it (Vite and its plugins, Tailwind, shadcn, TypeScript, ESLint,
     Vitest, a CLI: `_shared` lists some under `dependencies`), and the
     root's and `apps/www`'s,
     since it takes effect at its merge, in CI and in the site's build.
     The check doesn't tell that major apart yet: it rests on `AGENTS.md`
     alone (decision 4). A new dependency stays a guardrail.

   A test is never skipped, deleted or made weaker to get green
   (`AGENTS.md`).
3. **The release review also reads the process** that builds and ships
   what it reviews: `.github/` and `scripts/` since the last release, which
   the maintainer approved one pull request at a time, never together. Its
   prompt ([independent-review.md](../../operations/independent-review.md))
   names them, and asks for every change that breaks a document, raises
   access or adds a host.
4. **One line, three places.** `AGENTS.md`'s table, the `guardrails`
   check's classifier (`scripts/guardrails/classify.mjs`) and
   `.github/CODEOWNERS` draw the same line.
   `scripts/guardrails/codeowners.test.mjs` holds the last two equal: a
   tracked file is owned exactly when every change to it is a guardrail.
   One line rests on `AGENTS.md` alone for now: a major of a build or
   check dependency, which the check reports as delivery like any other
   range move (`TODO.md`).

## Alternatives

- **npm-facing code kept until `/dev/` is isolated** (ADR 0029, step 4):
  every SDK or CLI change would wait for the maintainer, which is what they
  don't want. Its first reason, a widget's release bundling `main`'s SDK
  unread, went with the release review. Its second, below, already holds
  for the widgets' code, which agents merge.
- **CODEOWNERS on the release paths only:** the process would then rest on
  the check alone, which an identity holding `workflows` can forge
  (`guardrails.md`, "A forged check").

## Consequences

- **The maintainer approves:** releases, and changes to the process. They
  read an independent review before each (ADR 0012).
- **A release can still be built from a later commit than the one its
  review read** (before this record too): the widgets' release job builds
  every declared, unreleased version from the commit its run is on, and
  the npm publish runs on any push while a version is unpublished. With
  more merged unread, that matters more: tying each release to its
  reviewed tree is the first item of `TODO.md`'s section 1. Until then:
  - **after a release's merge, agents merge nothing into `main`** until
    that commit's runs have released it (`deploy-apps` pushed
    `widgets-dist`, or `release.yml` published to npm), and arm no
    auto-merge into `main` at all (`AGENTS.md`: one armed earlier merges
    whenever its checks pass, behind a release): a newer push would
    otherwise cancel the pending run, or follow a failed one, and build the
    release from its own tree. After a failed run, only a re-run of that
    same commit that releases it, the maintainer's go to resume naming the
    commit, or the version reverted ends the freeze;
  - the maintainer approves the `npm` environment only for the run of the
    Version Packages merge commit, and `widgets-dist` only for a
    release's own merge commit.
- **The CLI's security modules rest on the npm release review.** A change
  to `protect`, the deploy or the age checks reaches other people's CI,
  with their tokens, only in a release; that release's review is the one
  reading of it besides the agent's, and its prompt names them
  (`independent-review.md`). CI's own evidence about them comes from the
  changed code: `scripts/smoke/create-widget.sh`, in `gate`, checks a
  scaffold's age exceptions with `age-exceptions.mjs`, run by its path.
- **A delivery module whose test also reaches guarded code** keeps that
  test the maintainer's (`release-check`, `verify-release`, `upgrade` and
  `manifest`, whose tests import a guarded module or name one by its
  path): changing such a module's behaviour can need the go for its
  test, as the "tests" row says.
- **`main` holds code no one but an agent has read,** SDK and CLI included,
  until the next release review. It reaches no one through npm or a
  widget's install URL before that. It does reach, until ADR 0028's
  decision 9 isolates them:
  - **`/dev/` and `/template-preview/`,** on the released widgets'
    origin: in the same Grist host, code there can read what any released
    widget keeps in the browser's storage (people's keys, ADR 0010) and
    send it out, whatever the policies say: a `<meta>` policy doesn't stop
    a navigation (`location.href`, `window.open`), same-origin pages
    without a `connect-src` can be framed, and a widget's `src/` can make
    the build emit a page with no policy at all (an HTML or SVG file under
    `assets/`, `TODO.md`). Guarding a spec's `csp:` protects the released
    widgets themselves, not this. It runs only when someone opens a
    `/dev/` widget or the template's preview;
  - **the site's build,** which assembles the released widgets from
    `widgets-dist` in the same run, on both origins (GitHub Pages and
    Cloudflare Pages build the site apart): the MDX pages and the
    dependencies run there, and could change a released copy as served
    until the next build. A stylesheet's `@plugin` or `@config` line,
    which Tailwind loads and runs there too, is guarded wherever the
    stylesheet is: the check refuses a new one in delivery CSS, an import
    of a file that isn't a stylesheet, which could hold one, and a
    `lang.css` query, which builds any file as one. The site's code stays a guardrail for that
    reason; the MDX pages and dependency updates were delivery before this
    record;
  - **the release job's demos,** at a release: `release-build` loads the
    released widgets' `src/` and the SDK in Node to write their demos
    (`scripts/widgets/demos.mjs`), in the job that holds the release's
    archive. Since #204 a demo travels only with its widget's release, so
    the release review reads what writes it. Widget code was delivery
    before this record; the SDK joins it;
  - **the widgets' criteria tests:** `widgets/_shared/testing.ts` is
    guarded, but it renders every widget through the SDK's emulator
    (`grist-widget-sdk/emulator/testing`, `packages/core/src/emulator/`),
    which is npm-facing code: a change there can make a write or a mapping
    pass in the tests and fail in Grist, and the `tests` check counts only
    tests skipped or removed. The release review names such a change;
  - **the Actions cache:** code that runs on `main` (CI's tests,
    `release-build`'s demos) can write entries to `main`'s cache, and
    `publish-build` and `release-build` restore the pnpm store from it
    before they build what a release ships. The release review reads the
    source, not the store. Widget code could already; the SDK joins it.

  The maintainer accepts all five by accepting this record. Building the
  releases without the cache, refusing a page with no policy, and decision 9's isolation are
  the next steps to remove them (`TODO.md`).
- **Until ADR 0028's step 2 is set up,** `AGENTS.md`'s table is the only
  merge authority, and the agents keep it. The check and CODEOWNERS enforce
  it from then. While the agents' identity holds `workflows`, the check can
  be forged, and CODEOWNERS holds only the paths that are guardrails
  whatever the edit. What the check alone reads (a widget's version raised
  in its `package.json`, the root `package.json`'s scripts,
  `pnpm-workspace.yaml`'s settings, the rest of `guardrails.md`'s "A forged
  check") rests on the agents' rules. A widget's release will also rest
  on the `widgets-dist` environment's required reviewer, the maintainer
  (ADR 0029, decision 1): since #204, `deploy-apps` names that
  environment only for a run that releases something, so the reviewer
  holds no other deploy of the site (`guardrails.md`, setup step 3).
- **Records updated with this one:** `AGENTS.md`'s table, the statuses of
  ADRs 0012, 0017, 0027, 0028 and 0029, `guardrails.md`, `independent-review.md`'s
  release review and setup step 3 (`guardrails.md`), `upkeep.md`, the
  `fix-issue` and `catalog-upgrade` skills, and `TODO.md`.
