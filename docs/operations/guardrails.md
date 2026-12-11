# The guardrails and tests checks

[ADR 0028](../decisions/0028-continuous-delivery.md), step 2 (decisions 1
and 3): which pull requests are delivery, and which are guardrails that need
the maintainer's approval in GitHub. This page covers:

- what the two checks decide;
- how they run;
- the maintainer's setup;
- what the checks can't stop.

## What the checks decide

`main`'s ruleset requires them as `guardrails-main` and `tests-main`.

**`guardrails`**, from `scripts/guardrails/classify.mjs`.

A pull request is **delivery** when both hold (a path that sets what agents
or tools do is a guardrail first, wherever it is: an `AGENTS.md` or
`CLAUDE.md`, a `.claude/`, `.github/` or `.githooks/` directory, `.mcp.json`,
`.npmrc` and other package-manager or git configuration, a `*.config.*`
file, a `tsconfig*.json` or a Vitest workspace (a tool looks one up from
its files' own directory), a tracked `node_modules/` (a package resolves
from the importing file's directory upward), a stylesheet that adds an `@plugin` or
`@config` line (Tailwind loads and runs that module when it builds), an
`@import` or `@reference` of a file that isn't a stylesheet (which could
hold one; a package by its bare name stays delivery), a file that adds a
`lang.css` query (which builds any file as a stylesheet), a
`CODEOWNERS` file, an added or removed `package.json`, workspace or lockfile, and
anything not a regular file, such as a symlink or a submodule):

- its author is the agents' identity or `dependabot[bot]`, as listed in
  `.github/guardrails.json`, and its head branch is in this repository;
- it changes only the following (ADR 0030: the releases and the
  repository's process are the maintainer's, the rest the agents'):
  - `widgets/<slug>/src/`, for a widget the base has. Its `index.html` and
    `public/` are guarded: the build puts the Content Security Policy into
    `index.html`, and a page in `public/` ships without it (ADR 0016).
  - `widgets/_shared/`, except for:
    - `vite.ts` and what it imports, and what any script in `scripts/`
      imports (`report.mjs`, which `check-widgets` runs, for one);
    - `testing.ts`;
    - `csp.*`;
    - `plugin-api*`;
    - `components.json`;
    - `_shared`'s own `package.json` (outside its ranges), `eslint.config.*`
      and `tsconfig*.json`. These three are stricter than the ADR's list:
      they set how every widget is built and checked.
  - npm-facing code, which reaches npm only through a release: a
    package's `src/`, `bin/`, `tests/` and `README.md`, for a package the
    base branch already has (a new package stays the maintainer's), the
    API report (`packages/core/api/`'s `*.api.md` and `reference.json`,
    not the rest of that folder), and the template's `src/` and
    `README.md`, except for what builds, checks, packs or deploys:
    - what a script in `scripts/` or a package's `scripts/`, a
      `*.config.*` file or the site's code imports, and what a
      configuration names by its path (a test run's setup file, not
      followed further): today the CLI's
      `check`, `deploy`, `demo`, `demo-page` (which writes into the site's
      `_headers`), `grist-local` and `help`. Imports are read as written: a
      module a shell script runs by its path, or one imported through a
      path built at run time (`join`), isn't followed, and data a module
      imports (JSON) isn't code. CI runs those in jobs that hold no
      credential, and the release review reads them. So some of CI's
      evidence comes from code the pull request may change:
      `scripts/smoke/create-widget.sh`, in `gate`, checks a scaffold's age
      exceptions with the CLI's `age-exceptions.mjs`, which is delivery;
    - the tests of all these, and of `_shared`'s guarded files: a test that
      imports one, names its path, runs a guarded `bin/`, or is named after
      one.
  - A widget's `SPEC.md` that keeps every `**AC-n**` and its `csp:` (the
    hosts its policy allows stay the maintainer's until `/dev/` is
    isolated, [ADR 0030](../decisions/0030-process-and-releases.md)), and
    keeps or lowers its `bundle-kb:` (the budget `check-widgets --sizes`
    holds it to).
  - Added `.changeset/*.md` files.
  - The site's pages (`apps/www/content/`; its code and configuration run
    in the build that places the released widgets, and are guarded until
    ADR 0028's decision 9 builds them apart), `docs/` outside `decisions/`
    and `operations/`, and `catalog/`.
  - `TODO.md`, when only whole top-level items are removed (an item and
    its indented lines), and nothing else.
  - Dependency ranges (`scripts/guardrails/deps.mjs`):
    - In a `package.json`: an existing dependency's range, moved to another
      plain range or `catalog:`, with nothing else changed.
    - In `pnpm-workspace.yaml`: a catalog entry's range, with nothing else
      changed.
    - Either way, not a major of what builds or checks (ADR 0030): a
      dependency in `devDependencies`, in the root's or the site's
      manifest, or a build tool by its name whatever field lists it
      (`BUILD_TOOL`: Vite and its plugins, Tailwind, shadcn, TypeScript,
      ESLint, Prettier, Vitest...); a catalog entry when a manifest at the
      base, the head or `main`'s tip uses it as one. A `catalog:` range is
      read through the catalog. A major is a move off the range's release
      line as npm's caret reads it (a 0.x minor is one), and a range with
      no upper bound or with `||` counts as one.
    - In `pnpm-lock.yaml`:
      - no section changes apart from `importers`, `catalogs`, `packages`
        and `snapshots` (`overrides` may only be written in another order);
      - no direct dependency added, aliased, or moved to anything that
        isn't a registry version;
      - every package is resolved by integrity;
      - every package it adds or changes is checked against the registry:
        the same integrity, and published longer ago than the base's
        `minimumReleaseAge`.

A pull request that isn't delivery is a **guardrail**. It passes once the
maintainer's latest decisive review (approve, or request changes) approves
its head commit. A new push needs a new approval.

A pull request that changes a published package's `version` fails, whatever
the approval, unless its author is in `releaseAuthors`: the Version Packages
pull request's author, `github-actions[bot]`. A catalog widget's `version`
(a private package) is raised in the release's pull request until ADR 0027's
train lands (ADR 0029, step 3): that makes it a guardrail, which the
maintainer approves.

**`tests`**, from `scripts/guardrails/tests-check.mjs`. It is static and
compares the head with the base. It fails when:

- a test file gains a skipping or failing marker;
- the changed test files hold fewer test calls;
- a widget the pull request touches has a criterion that no test names.

As for `guardrails`, the maintainer's approving review of the head commit
lifts it: a test removed on purpose (an SDK major dropping names, a
criterion retired, calls folded into one `it.each`) can merge that way.

## How they run

`.github/workflows/guardrails.yml` runs on `pull_request`, for a pull
request into `main`, and on `pull_request_review`. It uses no privileged
trigger: it runs from the pull request's merge commit, with a read-only token
and no secret, so it can change nothing. The pull request is data:

- its metadata and reviews come from the API;
- its files are read with `git cat-file`, at its merge-base and its head;
- `.github/guardrails.json` is read from `main`'s tip.

Nothing in it is installed, built or run. The workflow file runs as the
merge commit has it; the checker, `scripts/guardrails/`, runs from a
worktree of the merge commit's first parent, `main`'s tip, so an agent's
change to it is judged by `main`'s, as a guardrail.

Two locks, then, on what decides the checks:

- **`main`'s checker** classifies `.github/` and `scripts/` as guardrails;
- **CODEOWNERS:** `.github/CODEOWNERS` gives the maintainer every path
  where a change is a guardrail by its path alone (`.github/` and
  `scripts/` among them), and `main`'s ruleset requires the code owner's
  review there from step 2 of the setup, whatever the checks say. That is
  what holds a change to the workflow file itself, or a new workflow (a
  fork's included), since those run as the pull request has them. GitHub
  reads CODEOWNERS from the base branch, so a pull request can't change who
  reviews it, and a push dismisses the review.

CODEOWNERS starts from `* @maintainer`, so a new file is theirs too, then
gives no owner to the paths where a change can be delivery: there, the
check decides, from the change's author and content. The paths it leaves
to the check are:

- `widgets/<slug>/src/`, `SPEC.md` and `package.json`, for each widget by
  name, so a new widget or package (its manifest runs its install
  scripts) stays the maintainer's until its first pull request adds its
  lines;
- `widgets/_shared/`, apart from what builds or checks the catalog (the
  plugin API, and `report.mjs`, which `check-widgets` runs, among them),
  and the tests named after it;
- `packages/<name>/src/`, `bin/`, `tests/` and `README.md`, for each
  package by name, and the API report (`packages/core/api/*.api.md` and
  `reference.json`), apart from the CLI modules a script imports and the
  tests that name or import guarded code (those, the docs' snippets check,
  the API reference's test); the template's `src/` and `README.md`; and
  the packages' and the template's `package.json`;
- `pnpm-lock.yaml`, the `pnpm-workspace.yaml` files, the root
  `package.json` and `TODO.md`;
- `apps/www/content/`, `catalog/`,
  `docs/` outside `decisions/` and `operations/`, and the changesets
  (`.changeset/*.md`).

What sets what agents and tools do (`AGENTS.md`, `.claude/`, `.github/`
and the rest of the first rule above, a `CODEOWNERS` file, and a new
`package.json`, workspace or lockfile) is the maintainer's wherever it is.
The manifests, workspaces and lockfile there are have no owner: a change
within their dependencies can be delivery.
GitHub matches CODEOWNERS' patterns by case, the check doesn't: an
`agents.md` under a path left to the check rests on the check.

`codeowners.test.mjs` holds that a tracked file is owned exactly when every
change to it from its text on `main` is a guardrail (left as it is,
emptied, edited or removed), and that a new file CODEOWNERS gives the
maintainer is a guardrail: CODEOWNERS asks no review the check wouldn't,
and leaves to the check only what it must read. It matches CODEOWNERS'
patterns as GitHub documents them (a wildcard in the last name, as in
`docs/*`, stays at that level). A change to the check's rules that moves a
path from one side to the other fails that test until CODEOWNERS follows,
and so does a new widget, package or test of guarded code, until its
first pull request adds its lines.

The check fails closed when CODEOWNERS isn't in force on `main`: if a rule
of the file at `main`'s tip names anyone but the maintainer, if the check's
own files (and a new workflow or script) don't resolve to the maintainer
alone, or if GitHub's API reports errors in it (an unknown owner, a renamed
login), no pull request is delivery. So too once `main`'s rules require
`guardrails-main` or `tests-main` but not the code owner's review, with a
push dismissing it (a partial setup, or a later edit): CODEOWNERS binds
only through that rule. The check reads rulesets (`rules/branches`), not
classic branch protection: keep `main`'s rules in rulesets only (setup
step 2). Until step 2 of the setup, `main` requires neither
the checks nor that review, and nothing here is enforced: `AGENTS.md`'s
"Who merges what" decides.

The workflow has three jobs:

- **`compute`** holds a read-only token and computes both results.
- **`guardrails-main`** and **`tests-main`** are named as `main`'s ruleset
  requires them. Each is red unless its result is a success, and a missing
  result fails.

A result is computed for the run's own head commit, from its event: if the
pull request has moved on (a re-run of an old run, or a push since), the run
fails, and the latest run gives the result. It also fails unless its
checkout of `main` is still `main`'s tip: update the branch for a fresh run.
Each check job also fails, never skips, unless the pull request's base is
`main`.

A review (submitted, edited or dismissed) runs the workflow again, which
reads the reviews again, with no relay. Its run, like a
push's, fails once `main` has moved: then update the branch, which gives a
fresh run. Updating moves the head, so a guardrail needs the maintainer's
approval again, of the new head.

A review can't be filtered by branch: a review of a pull request into
another branch runs the workflow too, and its checks fail (a skipped check
would count as passing). If that pull request's head is also the head of a
pull request into `main`, the red result can be the latest there. Re-run the
latest `pull_request` run of the pull request into `main`, or push to it.

GitHub Actions reports the checks itself, with no App. Nothing else can
report a green check of those names from GitHub Actions, while no identity
but the owner holds the `workflows` permission (not met today: see "A
forged check" below):

- the workflow runs only for a pull request into `main` (a review of
  another pull request runs it too), and each check fails unless its base
  is `main`. A pull request into another branch, whose base could carry
  changed scripts, never gets a green check;
- each result is for the run's own head commit;
- a job of those names in another workflow, or this one changed, is a
  change under `.github/` at the pull request's head, which needs the
  code owner's review;
- no workflow grants `checks: write` or `statuses: write`, and every
  workflow sets its permissions at the top. `credential-jobs.test.mjs`
  holds this.

`main` requires the checks from GitHub Actions, so a commit status of the
same name doesn't count; the check fails closed if `main`'s rules take
them from any other source.

**`widgets-dist`** takes pushes only from its deploy key. Its ruleset lets
nothing else create, update, delete or force-push it (nor `gh-pages`, which
nothing uses). Only the `widgets-dist` environment holds the key, for `main`
alone, and only `deploy-apps.yml`'s `release-widgets` job names that
environment. So no other branch, and no older version of a workflow (which a
dispatch from a branch would run, and which names no such environment), can
push there: not with `GITHUB_TOKEN`, an agent's token or the owner's. The
job checks the archive with a checkout that holds no credential; the key is
checked out on its own only for the push, which runs nothing but git.
Cloudflare's build of gristwidgets.com, which reads `widgets-dist`, then
serves only what the release job pushed, as long as nothing else in the
same build changes the copy (the MDX pages and the dependencies run there
too, [ADR 0030](../decisions/0030-process-and-releases.md), until ADR 0028's
decision 9 builds the released tree apart). A direct change to it (withdrawing
a version, say) is the maintainer's: they lift the ruleset for it.

**`owner-actions.yml`** adds every push and review made by the owner account
(a review through the `guardrails` run it started, by `workflow_run` from
the default branch, which reads only its actor and holds `issues: write`)
to the issue `ownerActivityIssue` names in `.github/guardrails.json` (until
it is set, the oldest issue labelled `owner-activity`), and mentions the
maintainer, so they get an email that a deleted comment doesn't take back.

**A green `guardrails-main` isn't merge authority.** `AGENTS.md`'s "Who
merges what" decides, and only it: not the check's result, nor a reading of
whether the setup below is in place. [ADR 0029](../decisions/0029-releases-on-demand.md)
(decision 4) says what it becomes at step 2: the maintainer's approval in
GitHub instead of a go, on a guardrail. npm-facing code is delivery from
[ADR 0030](../decisions/0030-process-and-releases.md), not from step 4:
it reaches no one but through a release, which the maintainer approves
after reading its review. The check says so in its summary.

## The maintainer's setup

Three steps, with no App: one deploy key. No Actions policy is needed: no
workflow runs on `pull_request_target`, which GitHub blocks by default on
public repositories since 2026-12-02. Leave that block in place.

1. **The agents' identity.**
   - Check that the owner account's tokens are revoked from every agent
     surface:
     - cloud sessions;
     - local Claude Code;
     - browser and computer-use agents;
     - the claude.ai GitHub integration.
   - The agents work as `ai-agent-b`, with `write` access only, and nothing
     but your account may hold the `workflows`, `administration`,
     `secrets`, `variables` or `environments` permission.
   - **Not met today:** the agents' cloud sessions push through the Claude
     GitHub App, which holds `workflows`, so `ai-agent-b`'s pushes may add
     or change a workflow. CODEOWNERS still holds such a change for your
     review before it merges, but its runs can report a check of any name
     (see "A forged check" below). It is met once the agents push through
     a token without `workflows`, or once the repository moves to an
     organization whose rulesets restrict workflow changes.
   - `.github/guardrails.json` names the agents' identity and the
     maintainer.
   - The secret `CHANGESET_PUSH_TOKEN` stays unset: delete it if present
     ([releasing.md](./releasing.md)). A token with `workflows` is a second
     identity holding it, and the Version Packages pull request must come
     from `github-actions[bot]`, on `changeset-release/main`.
   - Once it is met, a pull request that changes `.github/workflows/`
     can't be pushed by an agent: the agents prepare it, and you push the
     branch they hand you.
2. **The rulesets.** Apply them with your own `gh`:

   ```bash
   repo=ArthurBlanchon/grist-widget-sdk
   # main: replaces today's "Protect default(main) branch" (27233082).
   node scripts/guardrails/rulesets.mjs main \
     | gh api -X PUT "repos/$repo/rulesets/27233082" --input -
   node scripts/guardrails/rulesets.mjs branches \
     | gh api "repos/$repo/rulesets" --input -
   ```

   From then on:
   - `main` requires `gate`, `guardrails-main` and `tests-main` from GitHub
     Actions, with no bypass, on a branch up to date with `main`;
   - `main` requires your review of a pull request that changes a path
     CODEOWNERS gives you (every path where a change is a guardrail by its
     path alone), and a push dismisses it;

   Then check, as the agents' identity, what this rests on, before relying
   on it:
   1. open a pull request that changes a file in `scripts/` (a comment
      will do): GitHub must block its merge with "Code owner review
      required", even with `required_approving_review_count` at 0. Then
      push to it a `git mv` of a record from `docs/decisions/` to `docs/`:
      if the block goes, a move out of an owned path rests on the check
      alone, as "A forged check" says. Close it;
   2. approve a guardrail pull request: the `guardrails-main` and
      `tests-main` of the review's run must land on its head commit, and
      count there as the latest (the pull request turns mergeable). If they
      don't, say so on an issue: the re-run needs another way.
   - `widgets-dist` and `gh-pages` take pushes from a deploy key only.

   Do step 3 first, or the next release can't push `widgets-dist`.
3. **The `widgets-dist` deploy key.**
   - Make a key pair: `ssh-keygen -t ed25519 -N "" -f widgets-dist`.
   - Settings, Deploy keys: add `widgets-dist.pub`, with write access.
     Check it is the repository's only deploy key: the ruleset lets any
     deploy key through.
   - Settings, Environments: configure `widgets-dist` (GitHub creates it
     the first time the release job names it; create it if it isn't
     there): deployment branches `main` only, and you as its required
     reviewer, with "Prevent self-review" on ([ADR 0029](../decisions/0029-releases-on-demand.md),
     decision 1). `deploy-apps` names it only for a run that releases
     something, so the reviewer holds no other deploy of the site: a
     widget's release is your approval of that job,
     outside any check, while a check can be forged. Approve only the run
     of the release's own merge commit (ADR 0030). With "Prevent
     self-review", a run your account starts (your own merge, a re-run) can't
     be approved: release pull requests are merged as the agents' identity.
     Add the private
     key there as the secret `WIDGETS_DIST_DEPLOY_KEY`, then delete both
     files.
   - Give the `npm` environment the same: you as its required reviewer,
     with "Prevent self-review" on, the Version Packages pull request merged
     by the agents' identity, and its run approved only for that merge
     commit (ADR 0030). `github-pages` keeps no reviewer: the site deploys
     without you (ADR 0030), and Cloudflare Pages has no such gate anyway.
   - Check that the `github-pages` and `npm` environments deploy from
     `main` only, and that Cloudflare Pages' production branch is `main`:
     an older workflow version dispatched from a branch would otherwise
     deploy or publish that branch's build.
   - Optionally, open an issue for the owner account's activity and put its
     number in `.github/guardrails.json`'s `ownerActivityIssue`.
   - Check that a branch can't carry a fork's workflow: as the agents'
     identity, push a branch at a fork pull request's commit that changes
     a workflow (a harmless one). If GitHub accepts it, delete the branch
     and note it in the threat model below.

Once step 2 is done, a guardrail pull request needs your approving review
on GitHub instead of a go typed in a session. The independent review still
comes first ([independent-review.md](./independent-review.md)): a session's,
on the maintainer's subscription, posted on the pull request. It stays
advice, never a check (ADR 0029: no model runs in CI).

## What the checks can't stop

The threat model of step 2.

The checks guard against an agent's mistake, not against a deliberate
attacker: an agent that means to get around them can (a forged check,
below), and the agents' rules and the maintainer's reading are what stop
it. So a way around the classifier that takes intent (a statement split
to dodge a pattern, an escaped name) is recorded as a nit, not chased:
the classifier grows for what an agent could do by mistake.

- **A guardrail with the wrong label.**
  - **What protects it:** the delivery list is short and positive. Every
    path not on it is a guardrail, including any new file outside the
    listed directories.
  - **What is left:** delivery code still runs once merged:
    - in the site build;
    - in a widget;
    - from npm, in people's projects.

    The maintainer's release, after a review of everything since the last
    one (ADR 0029), and decision 2 (credentials never meet merged code)
    bound it.
- **A guardrail check edited by the pull request it checks.**
  - **What protects it:** the checker and its configuration run and are
    read as `main`'s tip has them, never the pull request's. The workflow
    file runs as the pull request has it, but a change to it (or a new
    workflow) is under `.github/`, which needs the maintainer's review by
    CODEOWNERS, whatever the check says. A push dismisses that review, and
    the check fails closed when `main`'s CODEOWNERS isn't in force.
  - **What is left:** nothing for its merge, as long as the ruleset
    requires the code owner's review (step 2 of the setup checks it). What
    its runs report elsewhere is a forged check, below.
- **A lockfile edited by hand.**
  - **What protects it:** beyond its packages, every dependency the graph
    (`snapshots`) adds or moves must be:
    - that package, not an alias, link or file;
    - at a version the lockfile resolves, itself checked on the registry;
    - declared by its dependent's manifest on the registry, at a version
      its range (or an override) allows.

    An importer's version must satisfy its specifier, and the file must
    keep `pnpm`'s own layout (no YAML anchors, tags, nested flows or
    repeated keys that a reader could take two ways).
  - **What is left:** a version the ranges allow, older than the one
    `pnpm` would pick. The gate's frozen install refuses a lockfile that
    doesn't match the manifests, but not one that picks another allowed
    version.
- **A branch started before a guarded import was added.**
  - **What protects it:** what is guarded is read at the merge-base and at
    `main`'s tip, which the pull request merges into. `main` requires the
    branch to be up to date, so the tip read is the one it merges into.
  - **What is left:** nothing.
- **A forged check.**
  - **What protects it:**
    - `main` takes the checks only from GitHub Actions;
    - the only Actions jobs of those names are this workflow's, which runs
      only for a pull request into `main` and fails otherwise. Another
      workflow with a job of those names, a fork's included, is a change
      under `.github/` at the head it reports on: that head can't merge
      without the code owner's review;
    - each result is for the run's own head commit, so re-running an old
      run can't turn another commit green;
    - no workflow holds `checks: write` or `statuses: write`.
  - **What is left:** a workflow that grants either, or that names a job
    like these, on a branch of this repository. It can't merge without
    the code owner's review, but it runs where it is pushed, and could
    report a green `guardrails-main` or `tests-main` on another pull
    request's head. The test refuses the first; and every workflow version
    anyone pushes, the maintainer's branches included, must grant neither
    (the history so far does not) and set its permissions at the top: a
    branch is a version a dispatch can run.

    **The agents' identity can push one** (setup, step 1: the Claude
    GitHub App holds `workflows`). Once step 2 of the setup is in place,
    a forged check lifts only what the check alone guards: CODEOWNERS
    still requires the maintainer's review of every path that is a
    guardrail by its path, whatever the check says. (Before step 2,
    neither is required.) What it would let through:
    - a dependency change the check refuses (a major, a package too young,
      a lockfile edited by hand);
    - any other change to a `package.json` (its `scripts`, `bin`,
      `exports`, `files`, `packageManager` or `pnpm` fields), or to a
      `pnpm-workspace.yaml` outside its catalog (`minimumReleaseAge`,
      `minimumReleaseAgeExclude`, `onlyBuiltDependencies`, `packages`).
      A manifest's lifecycle scripts (`preinstall`, `postinstall`,
      `prepare`, as the root's sets git's hooks) are code run on every
      `pnpm install`, the maintainer's machine and the agents' included,
      not only in CI;
    - a symlink, a submodule or any file that isn't a regular one, on a
      path left to the check: CODEOWNERS can't see a file's mode;
    - a guarded file moved to a path left to the check, if GitHub asks
      a renamed file's code owners at its new path only (step 2 of the
      setup checks it);
    - a catalog widget's version raised: its release;
    - a widget's `SPEC.md` criterion removed, its `csp:` changed, its
      `bundle-kb:` raised, or a spec added or removed;
    - a stylesheet that adds an `@plugin` or `@config` line, or imports a
      file that isn't a stylesheet; a file that adds a `lang.css` query;
    - a guarded name in another case (`claude.md`, `.Claude/`,
      `Tsconfig.json`, `X.Config.ts`): the check matches names without
      case, as a case-insensitive file system (macOS's, Windows')
      opens them, and CODEOWNERS can't;
    - `TODO.md` changed beyond whole items removed;
    - a new test of guarded code, or an import of it added to a test
      that had none (the tests that already name or import it are the
      maintainer's); a changeset changed or removed;
    - a pull request by another author, or from a fork, and fewer tests
      (`tests-main`).

    This is not an accepted way to deliver. ADR 0028 counts no rule that
    an agent merely keeps, and its decision 1 isn't met: until the agents
    push without `workflows`, ADR 0012 and `AGENTS.md`'s "Who merges what"
    govern these changes, as they do today, and the check is a second
    lock, not the approval. The workflow run stays in the Actions tab, and
    the release review (ADR 0029) reads what ships.
- **A malicious package in a Dependabot update.**
  - **What protects it:** every package added or changed must:
    - come from the registry;
    - match the registry's integrity;
    - be older than `minimumReleaseAge` (seven days).

    The gate's frozen install refuses a lockfile that doesn't match the
    manifests.
  - **What is left:** a package that is malicious and still unreported
    after seven days.
- **An approval taken over by a later push.**
  - **What protects it:** the approval must be of the head commit, every
    push recomputes the check, and a push dismisses the code owner's
    review.
  - **What is left:** nothing.
- **The re-run on a review removed by a pull request.**
  - **What protects it:** a review runs `guardrails.yml` as the pull
    request's merge commit has it; one that drops the `pull_request_review`
    trigger changes `.github/`, which needs the code owner's review.
  - **What is left:** nothing more than for any guardrail.
- **A classifier fixed on `main` after a pull request's first run.**
  - **What protects it:**
    - `main` requires a branch to be up to date before it merges;
    - a run fails unless the merge commit it checks out merges into
      `main`'s tip now, so a review's run after `main` moved fails, and
      updating the branch gives a fresh run with the current classifier.
  - **What is left:** nothing. The cost: a pull request is updated, its
    CI runs again and a guardrail is approved again, whenever `main` moved
    before its merge.
- **A push to `widgets-dist` by anyone but the release job.** That
  includes an older version of `deploy-apps.yml` dispatched from an
  agent's branch, which pushes as `github-actions[bot]`.
  - **What protects it:** the ruleset takes pushes from the deploy key
    only, and only `main`'s release job, through its environment, holds
    it.
  - **What is left:** until step 3 of the setup, the agents' rules.
- **The deploy key used elsewhere.** A write deploy key isn't held to the
  `workflows` permission: it could push a branch carrying a workflow that
  grants `checks: write`, and report a `guardrails-main` check for any
  commit.
  - **What protects it:** the key is in an environment for `main` alone,
    which only `release-widgets` names; it is checked out after the
    archive's check, for a push that runs nothing but git, and removed
    when the job ends. `main`'s code (a guardrail) decides what that job
    runs.
  - **What is left:** a guardrail change to that job, approved by the
    maintainer.
- **An older workflow version dispatched from a branch** (its file as that
  branch has it, which needs no `workflows` permission when the branch
  starts from an old commit).
  - **What protects it:**
    - it can't push `main`, `widgets-dist` or `gh-pages` (rulesets);
    - it can't publish to npm or deploy Pages: their environments take
      `main` only (step 3 of the setup checks it), and `npm` has a
      reviewer;
    - it reports no check `main` requires: none of those versions has a
      job of those names.
  - **What is left:** what its `GITHUB_TOKEN` may do elsewhere: open or
    comment on issues and pull requests, which is data to the checks.
- **A Version Packages pull request changed by an agent's push.**
  - **What protects it:** it may change only what `release.yml` writes,
    or it is refused; its changelogs aren't delivery, so it always needs
    the maintainer's approval of its head commit.
  - **What is left:** nothing more than for any guardrail. Its runs wait
    for the maintainer (pushed with `GITHUB_TOKEN`): approve them, let
    them finish, then review ([releasing.md](./releasing.md)).
- **A fork's workflow made a branch here.** A fork pull request's commits
  are in this repository (`refs/pull/<n>/head`); a branch pushed at one
  would run its workflows here, and one granting `checks: write` could
  report a green check for any commit.
  - **What protects it:** the agents never make a ref of a commit someone
    else wrote ([untrusted-input.md](./untrusted-input.md)). Whether GitHub
    refuses such a push without the `workflows` permission is checked at
    setup (step 3).
  - **What is left:** if GitHub accepts it, the agents' rule alone, until
    the repository moves to an organization, whose rulesets can require
    workflows (ADR 0028, decision 1).
- **A test made weaker but not fewer.**
  - **What protects it:** nothing here: `tests` counts calls and markers.
  - **What is left:** the release review (ADR 0029, decision 3): until
    then, nothing reads it on `main`.
- **The owner's token left on an agent surface.**
  - **What protects it:** `owner-actions.yml` reports every push and review
    the owner account makes, with a mention that emails the maintainer, to
    the issue the default branch names. Once a day, from the default
    branch, it also lists the account's activity and reviews of the last
    25 hours from GitHub's API.
  - **What is left:**
    - what the one-by-one reports miss shows only in the day's list, at
      most a day later: a push or merge whose message says `[skip ci]`,
      more than three tags pushed at once, a branch without the workflow
      or a review of a pull request whose `guardrails.yml` doesn't run on
      reviews;
    - the owner account's security log shows all of it.
- **An outside contribution re-pushed by an agent as its own.**
  - **What protects it:** nothing here: the author is the agents'
    identity.
  - **What is left:** the release review (ADR 0029, decision 3): until
    then, nothing reads it on `main`.
