# 0030. The maintainer approves the releases and the repository's process; agents merge the rest

- **Status:** proposed (#203)
- **Date:** 2026-12-06
- **Amends:**
  - [ADR 0012](./0012-merge-authority.md): its table becomes the one in
    `AGENTS.md` below;
  - [ADR 0028](./0028-continuous-delivery.md), decision 3: the list of
    delivery grows by what decision 2 below gives the agents;
  - [ADR 0029](./0029-releases-on-demand.md), decision 4 and its step 4:
    npm-facing code is delivery now, not once `/dev/` is isolated;
  - [ADR 0016](./0016-widget-csp.md), [ADR 0017](./0017-widget-options-version.md)
    and [ADR 0027](./0027-widget-release-train.md) (its "what an agent
    merges"): an outbound host added to a spec's `csp:`, a `migrate` that
    reads options differently, a raised access or a breaking change merges
    as the agents' (decision 2), and its release review names it. The
    policy's placement stays guarded (decision 1).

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
  catalog widget, only through a release they approve, apart from the two
  paths "Consequences" names until the site is built apart.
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
   - **where a widget's Content Security Policy is placed:** its
     `index.html` and `public/` (ADR 0016: the build puts the policy into
     `index.html`, and a page in `public/` ships without it), and the
     template's;
   - **what builds, checks, packs or deploys:** every `*.config.*` file,
     the packages' `scripts/` and TypeScript and lint configuration,
     `widgets/_shared/`'s build and check files, the site's code
     (`apps/www/` outside `content/`: it runs in the build that places the
     released widgets, until ADR 0028's decision 9 builds them apart), and
     every module these and `scripts/` import, wherever it is (today the
     CLI's `check`, `deploy`, `demo`, `demo-page`, `grist-local` and
     `help`), with the tests that exercise them;
   - **what agents are told:** `AGENTS.md` and `CLAUDE.md` anywhere,
     `.claude/`, `docs/decisions/`, `docs/operations/`;
   - **security:** a security fix, an advisory, `SECURITY.md`;
   - **anything new outside the list in decision 2**, a new package or
     widget included (its manifest's install scripts run in CI).
2. **The agents', once green:**
   - **npm-facing code:** the SDK's and the CLI's `src/`, `bin/`, `tests/`,
     README and API report (`packages/core/api/`), and the template's
     `src/` and README. Their manifests outside a dependency's range, their
     TypeScript configuration (`packages/core/tsconfig/`, the template's
     `tsconfig*.json`) and the template's other files stay guarded. The CLI's security modules leave the
     guardrails with it: `protect`, `age-exceptions`, `release-check`,
     `verify-release`, `upgrade`, `update`, `package-manager`, and the
     `bin/` entries `create-grist-widget` and `grist-widget-deploy`. They
     run in widget owners' repositories, with an admin `gh` token
     (`protect`) or a write token (the deploy), and reach them only through
     an npm release;
   - **the catalog widgets:** their `src/` and spec (its criteria kept,
     ADR 0020), whether the change is breaking, raises access, adds an
     outbound host to the spec's `csp:` or reads options differently. It
     ships only in a release, whose review names such a change and the
     version it calls for;
   - **`widgets/_shared/`** outside its build and check files;
   - **the site's pages** (`apps/www/content/`), `docs/` outside
     `decisions/` and `operations/`, `catalog/`, and a done item leaving
     `TODO.md`;
   - **dependency updates,** within what the `guardrails` check allows:
     an existing direct dependency's range moved, every package the
     lockfile adds or changes from the registry with its integrity, and
     older than ADR 0006's age. Any amount for what ships in a widget or a
     package; a major of what builds or checks (a `devDependency`, the
     root's, `apps/www`'s or a `catalog:` entry used as one) needs the go,
     since it takes effect at its merge, in CI and in the site's build. A
     new dependency stays a guardrail.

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
- **A release can still be built from a later commit than the one its
  review read** (before this record too): the widgets' release job builds
  every declared, unreleased version from the commit its run is on, and
  the npm publish runs on any push while a version is unpublished. With
  more merged unread, that matters more: tying each release to its
  reviewed tree is the first item of `TODO.md`'s section 1. Until then,
  the maintainer approves a release's environment only for the run of its
  own merge commit.
- **The CLI's security modules rest on the npm release review.** A change
  to `protect`, the deploy or the age checks reaches other people's CI,
  with their tokens, only in a release; that release's review is the one
  reading of it besides the agent's.
- **`main` holds code no one but an agent has read,** SDK and CLI included,
  until the next release review. It reaches no one through npm or a
  widget's install URL before that. It does reach, until ADR 0028's
  decision 9 isolates them:
  - **`/dev/` and `/template-preview/`,** on the released widgets'
    origin: in the same Grist host, code there can read what a released
    widget keeps in the browser's storage. It runs only when someone opens
    a `/dev/` widget or the template's preview;
  - **the site's build,** which assembles the released widgets from
    `widgets-dist` in the same run, on both origins (GitHub Pages and
    Cloudflare Pages build the site apart): the MDX pages and the
    dependencies run there, and could change a released copy as served
    until the next build. The site's code stays a guardrail for that
    reason; the MDX pages and dependency updates were delivery before this
    record.

  The maintainer accepts both by accepting this record. Decision 9's
  isolation stays the next step to remove them (`TODO.md`).
- **Until ADR 0028's step 2 is set up,** `AGENTS.md`'s table is the only
  merge authority, and the agents keep it. The check and CODEOWNERS enforce
  it from then. While the agents' identity holds `workflows`, the check can
  be forged, and CODEOWNERS holds only the paths that are guardrails
  whatever the edit. What the check alone reads (a widget's version raised
  in its `package.json`, the root `package.json`'s scripts,
  `pnpm-workspace.yaml`'s settings, the rest of `guardrails.md`'s "A forged
  check") rests on the agents' rules, and a widget's release also on the
  `widgets-dist` environment's required reviewer, the maintainer
  (`guardrails.md`, setup step 3; ADR 0029, decision 1).
- **Records updated with this one:** `AGENTS.md`'s table, the statuses of
  ADRs 0012, 0028 and 0029, `guardrails.md`, `independent-review.md`'s
  release review and setup step 3 (`guardrails.md`), `upkeep.md`, the
  `fix-issue` and `catalog-upgrade` skills, and `TODO.md`.
