# 0030. The maintainer approves the releases and the repository's process; agents merge the rest

- **Status:** proposed (#203)
- **Date:** 2026-12-06
- **Amends:**
  - [ADR 0012](./0012-merge-authority.md): its table becomes the one in
    `AGENTS.md` below;
  - [ADR 0028](./0028-continuous-delivery.md), decision 3: the list of
    delivery grows by what decision 2 below gives the agents;
  - [ADR 0029](./0029-releases-on-demand.md), decision 4 and its step 4:
    npm-facing code is delivery now, not once `/dev/` is isolated.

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
  catalog widget, only through a release they approve.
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
   - **what builds, checks, packs or deploys:** every `*.config.*` file,
     the packages' `scripts/` and TypeScript and lint configuration,
     `widgets/_shared/`'s build and check files, and every module these and
     `scripts/` import, wherever it is (today the CLI's `check`, `deploy`,
     `demo`, `demo-page` and `grist-local`), with the tests that exercise
     them;
   - **what agents are told:** `AGENTS.md` and `CLAUDE.md` anywhere,
     `.claude/`, `docs/decisions/`, `docs/operations/`;
   - **security:** a security fix, an advisory, `SECURITY.md`;
   - **anything new outside the list in decision 2**, a new package or
     widget included (its manifest's install scripts run in CI).
2. **The agents', once green:**
   - **npm-facing code:** the SDK's and the CLI's `src/`, `bin/`, README
     and API report, the template's `src/`, `public/`, `index.html` and
     README, and their tests;
   - **the catalog widgets:** their code, spec (its criteria kept, ADR
     0020), page and public files, whether the change is breaking, raises
     access or adds an outbound host. It ships only in a release, whose
     review names such a change and the version it calls for;
   - **`widgets/_shared/`** outside its build and check files;
   - **the site's pages and code** (`apps/www/` outside its configuration),
     `docs/` outside `decisions/` and `operations/`, `catalog/`, and a done
     item leaving `TODO.md`;
   - **dependency updates of any size,** within what the `guardrails`
     check allows: an existing direct dependency's range moved, every
     package the lockfile adds or changes from the registry with its
     integrity, and older than ADR 0006's age. A new dependency stays a
     guardrail.

   A test is never skipped, deleted or made weaker to get green
   (`AGENTS.md`).
3. **The release review also reads the process** that builds and ships
   what it reviews: `.github/` and `scripts/` since the last release, which
   the maintainer approved one pull request at a time, never together. Its
   prompt ([independent-review.md](../operations/independent-review.md))
   names them, and asks for every change that breaks a document, raises
   access or adds a host.
4. **One line, three places.** `AGENTS.md`'s table, the `guardrails`
   check's classifier (`scripts/guardrails/classify.mjs`) and
   `.github/CODEOWNERS` draw the same line.
   `scripts/guardrails/codeowners.test.mjs` holds the last two equal: a
   tracked file is owned exactly when every change to it is a guardrail.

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
- **`main` holds code no one but an agent has read,** SDK and CLI included,
  until the next release review. It reaches no one through npm or a
  widget's install URL before that. It does reach, until ADR 0028's
  decision 9 isolates them:
  - **`/dev/` and `/template-preview/`,** on the released widgets'
    origin: in the same Grist host, code there can read what a released
    widget keeps in the browser's storage. It runs only when someone opens
    a `/dev/` widget or the template's preview;
  - **the site's build,** which assembles the released widgets from
    `widgets-dist` in the same run: the site's pages and code, the MDX
    pages and the dependencies run there, and could change a released copy
    as served.

  The maintainer accepts both by accepting this record. Decision 9's
  isolation stays the next step to remove them (`TODO.md`).
- **Until ADR 0028's step 2 is set up,** `AGENTS.md`'s table is the only
  merge authority, and the agents keep it. The check and CODEOWNERS enforce
  it from then; while the agents' identity holds `workflows`, the check can
  be forged, and CODEOWNERS is what holds the process's paths.
- **Records updated with this one:** `AGENTS.md`'s table, the statuses of
  ADRs 0012, 0028 and 0029, `guardrails.md`, `independent-review.md`'s
  release review, the `fix-issue` and `catalog-upgrade` skills,
  `widgets/AGENTS.md`, and `TODO.md`.
