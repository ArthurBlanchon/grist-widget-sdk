# The guardrails and tests checks

[ADR 0028](../decisions/0028-continuous-delivery.md), step 2 (decisions 1
and 3), amended by [ADR 0031](../decisions/0031-publication.md): which
pull requests are delivery, which get a warning (anything else, which an
agent merges after an independent review), and the one thing that blocks
until the maintainer approves it in GitHub: a weakened install defence.
This page covers:

- what the two checks decide;
- how they run;
- the maintainer's setup;
- what the checks can't stop.

## What the checks decide

`main`'s ruleset requires them as `guardrails-main` and `tests-main`.

**`guardrails`**, from `scripts/guardrails/classify.mjs`.

A pull request is **delivery**, with no warning, when both hold (a path that sets what agents
or tools do gets a warning first, wherever it is: an `AGENTS.md` or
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
- it changes only the following (ADR 0030's list, kept as what needs no
  warning):
  - `widgets/<slug>/src/`, for a widget the base has. Its `index.html` and
    `public/` get a warning: the build puts the Content Security Policy into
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
    hosts its policy allows: a warning, which matters most while `/dev/`
    shares the released widgets' origin, until ADR 0031's part 3), and
    keeps or lowers its `bundle-kb:` (the budget `check-widgets --sizes`
    holds it to).
  - Added `.changeset/*.md` files.
  - The site's pages (`apps/www/content/`; its code and configuration run
    in the build that places the released widgets, and get a warning),
    `docs/` outside `decisions/` and `operations/`, and `catalog/`.
  - `TODO.md`, when only whole top-level items are removed (an item and
    its indented lines), and nothing else.
  - The upkeep log (`docs/operations/upkeep-log.md`), when only runs'
    lines are added: whole top-level items, each starting with its date
    (`- 2026-12-12: `), above its first line, and nothing else (ADR 0030,
    amended).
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
      read through the catalog, at the head and at `main`'s tip. A major is a move off the range's release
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

A pull request that isn't delivery gets a **warning**: the check's
conclusion is `neutral`, its job passes with a warning annotation titled
`guardrails` or `tests`, and its summary lists every line. The job's check
run reads `success` either way: the annotation is what an agent reads
([independent-review.md](./independent-review.md), step 7). It gets an independent review before an agent
merges it, its warnings are written on the pull request and told to the
maintainer, and the next publication's summary lists them
([independent-review.md](./independent-review.md), step 7). An author the
list doesn't name, or a fork, is a warning too.

A pull request **blocks** (ADR 0031, decision 4) when it weakens what
protects every install, the maintainer's machine, the agents' and CI's:

- any change to an `.npmrc` (wherever it is, in any case), a pnpmfile
  (`.pnpmfile.*`, code pnpm runs at every install), or `.githooks/` (the
  root's `prepare` makes them git's hooks);
- a `package.json` that adds or changes a lifecycle script (`preinstall`,
  `install`, `postinstall`, `prepare`, `prepack`, `prepublishOnly`,
  `dependencies`, `pnpm:devPreinstall`, and the pre and post scripts of
  install, prepare, publish, pack, uninstall, version, shrinkwrap), or its
  `pnpm` field (pnpm's settings), a new manifest included; one the check
  can't read as a JSON object;
- `pnpm-workspace.yaml`: `minimumReleaseAge` lowered, removed or
  unreadable; a package added to `minimumReleaseAgeExclude`, `allowBuilds`
  or `onlyBuiltDependencies` (other than as `false`); any other setting
  added, changed or removed (`packages`, `catalog`, `catalogs` and
  `overrides` are warnings); a file whose top level isn't plain keys, each
  once; a workspace file added or removed;
- `pnpm-lock.yaml`: a layout the check can't read, a section of settings
  changed (`overrides` is a warning), a package or a dependency that isn't
  a registry version resolved by integrity, a package whose integrity
  isn't the registry's, younger than `minimumReleaseAge`, or not declared
  by its dependent on the registry, the registry unreadable; a lockfile
  added;
- a manifest, workspace or lockfile that isn't a regular file (a symlink).

Keeping or tightening these is free. A block passes once the maintainer's
latest decisive review (approve, or request changes) approves its head
commit, after their go: a new push needs a new approval. Its warnings
stay listed beside it.

The Version Packages pull request, from `releaseAuthors`
(`github-actions[bot]`) on `changeset-release/main` with only what
`release.yml` writes, gets no warning: its release review reads it, and
the `npm` environment's approval is the release. Anything more on that
branch is read as any pull request, with a warning, and so is a published
package's `version` moved anywhere else: `release.yml` publishes it on the
merge, so it is a release, with its release review (`AGENTS.md`). A catalog widget's `version` (a
private package) raised is a warning: its release, which `AGENTS.md`
gives a release review.

**`tests`**, from `scripts/guardrails/tests-check.mjs`. It is static and
compares the head with the base. It warns (`neutral`) when:

- a test file gains a skipping or failing marker;
- the changed test files hold fewer test calls;
- a widget the pull request touches has a criterion that no test names.

A test removed on purpose (an SDK major dropping names, a criterion
retired, calls folded into one `it.each`) says why on the pull request,
and its independent review weighs it. A test is never skipped, deleted or
weakened to get green (`AGENTS.md`).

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
change to it is judged by `main`'s, with a warning.

Two locks, then, on what decides the block:

- **`main`'s checker** reads every pull request as `main`'s tip has it;
- **CODEOWNERS:** `.github/CODEOWNERS` gives the maintainer the paths that
  always block (`.npmrc`, `.pnpmfile.*`, `/.githooks/`), and nothing
  else, and `main`'s ruleset requires the code owner's review there from
  step 2 of the setup, whatever the checks say. GitHub reads CODEOWNERS
  from the base branch, so a pull request can't change who reviews it, and
  a push dismisses the review. A lifecycle script, a pnpm setting or a
  lockfile blocks by its content, in files where most changes don't: the
  check alone holds those. GitHub matches CODEOWNERS' patterns by case,
  the check doesn't: an `.NPMRC` rests on the check.

`codeowners.test.mjs` holds that a tracked file is owned exactly when every
change to it from its text on `main` is blocked (left as it is, emptied,
edited or removed), that a new file at those paths is blocked and owned,
and that a new file CODEOWNERS owns is blocked. It matches CODEOWNERS'
patterns as GitHub documents them.

When CODEOWNERS isn't in force on `main` (a rule names anyone but the
maintainer, the paths that always block don't resolve to the maintainer
alone, GitHub's API reports errors in it, or `main`'s rules require
`guardrails-main` or `tests-main` but not the code owner's review, with a
push dismissing it), the check says so as a warning: it still blocks
what weakens an install itself. The check reads rulesets
(`rules/branches`), not classic branch protection: keep `main`'s rules in
rulesets only (setup step 2). Until step 2 of the setup, `main` requires
neither the checks nor that review, and nothing here is enforced:
`AGENTS.md`'s "Who merges what" decides.

The workflow has three jobs:

- **`compute`** holds a read-only token and computes both results.
- **`guardrails-main`** and **`tests-main`** are named as `main`'s ruleset
  requires them. Each passes on a success or a warning (`neutral`, with a
  warning annotation), is red on a failure, and a missing result fails.

A result is computed for the run's own head commit, from its event: if the
pull request has moved on (a re-run of an old run, or a push since), the run
fails, and the latest run gives the result. It also fails unless its
checkout of `main` is still `main`'s tip: update the branch for a fresh run.
Each check job also fails, never skips, unless the pull request's base is
`main`.

A review (submitted, edited or dismissed) runs the workflow again, which
reads the reviews again, with no relay. Its run, like a
push's, fails once `main` has moved: then update the branch, which gives a
fresh run. Updating moves the head, so a blocked pull request needs the
maintainer's approval again, of the new head.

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
  change under `.github/` at the pull request's head: a warning, which its
  independent review reads (it was the code owner's review's until ADR
  0031);
- no workflow grants `checks: write` or `statuses: write`, and every
  workflow sets its permissions at the top. `credential-jobs.test.mjs`
  holds this.

`main` requires the checks from GitHub Actions, so a commit status of the
same name doesn't count; the check fails closed if `main`'s rules take
them from any other source.

**`widgets-dist` and `site`** take pushes only from the deploy key. Their
ruleset lets nothing else create, update, delete or force-push them (nor
`gh-pages`, which nothing uses). Only the `publication` environment holds
the key, as `SITE_DEPLOY_KEY`, for `main` alone, and only `publish.yml`'s
`publish` job names that environment. So no other branch, and no older
version of a workflow (which a dispatch from a branch would run, and which
names no such environment), can push there: not with `GITHUB_TOKEN`, an
agent's token or the owner's. The job checks both archives with a checkout
that holds no credential (`release-check.mjs`, `publication-check.mjs`);
the key is checked out on its own only for the push, which runs nothing
but git. GitHub Pages and the production Cloudflare project serve `site`
as it is, with no build of their own ([site deploy](./site-deploy.md)),
so once they do, the people using the site get only what a publication
pushed; until then Cloudflare's production project still builds `main`
(ADR 0031, decision 6). A direct change to either branch (withdrawing a
version, say) is the maintainer's: they lift the ruleset for it.

**`owner-actions.yml`** adds every push and review made by the owner account
(a review through the `guardrails` run it started, by `workflow_run` from
the default branch, which reads only its actor and holds `issues: write`)
to the issue `ownerActivityIssue` names in `.github/guardrails.json` (until
it is set, the oldest issue labelled `owner-activity`), and mentions the
maintainer, so they get an email that a deleted comment doesn't take back.

**A passing `guardrails-main` isn't merge authority.** `AGENTS.md`'s "Who
merges what" decides, and only it: not the check's result, nor a reading of
whether the setup below is in place. A warning needs an independent review
before an agent merges; a release needs its release review (and the
maintainer's go until they say its environment requires their review),
and the maintainer's approval of its environment is the release; a block needs
the maintainer's go, then their approving review in GitHub
([ADR 0031](../decisions/0031-publication.md)).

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
     or change a workflow. Such a change merges with a warning (ADR
     0031), and its runs can report a check of any name before it does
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
     CODEOWNERS gives you (the paths that always block), and a push
     dismisses it;

   Then check, as the agents' identity, what this rests on, before relying
   on it:
   1. open a pull request that changes `.githooks/pre-push` (a comment
      will do): GitHub must block its merge with "Code owner review
      required", even with `required_approving_review_count` at 0. Close
      it;
   2. approve a blocked pull request: the `guardrails-main` and
      `tests-main` of the review's run must land on its head commit, and
      count there as the latest (the pull request turns mergeable). If they
      don't, say so on an issue: the re-run needs another way.
   - `widgets-dist`, `site` and `gh-pages` take pushes from a deploy key
     only.

   Do step 3 first, or the next publication can't push.
3. **The publication's deploy key.**
   - Make a key pair: `ssh-keygen -t ed25519 -N "" -f site-deploy`.
   - Settings, Deploy keys: add `site-deploy.pub`, with write access,
     and delete the old `widgets-dist` key, so that it is the
     repository's only deploy key: the ruleset lets any deploy key
     through. No release needs the old one meanwhile: the next is this
     workflow's.
   - Settings, Environments: create `publication` before the first
     publication pull request merges (GitHub would otherwise create it,
     with no reviewer, the first time `publish.yml` names it): deployment
     branches `main` only, and you as its required reviewer, with
     "Prevent self-review" on ([ADR 0031](../decisions/0031-publication.md),
     decision 1). `publish.yml` names it only for a push that raises the
     site's version, so a publication is your approval of that job,
     outside any check, while a check can be forged. Approve only the run
     of the publication's own merge commit (ADR 0030). With "Prevent
     self-review", a run your account starts (your own merge, a re-run)
     can't be approved: publication pull requests are merged as the
     agents' identity. Add the private key there as the secret
     `SITE_DEPLOY_KEY`, then delete both files. Then tell a session it is
     done: until then a publication merges on your go (`AGENTS.md`).
   - Once the first publication has pushed `site`: Settings, Pages, deploy
     from the branch `site`, folder `/docs`; the production Cloudflare
     project on the branch `site`, with no build command and `root` as its
     output ([site deploy](./site-deploy.md)). Then delete the
     `widgets-dist` environment and its `WIDGETS_DIST_DEPLOY_KEY`, which
     nothing names any more.
   - Give the `npm` environment the same: you as its required reviewer,
     with "Prevent self-review" on, the Version Packages pull request merged
     by the agents' identity, and its run approved only for that merge
     commit (ADR 0030). `github-pages` keeps no reviewer: once Pages
     serves the `site` branch, it deploys only what a publication pushed.
   - Check that the `publication` and `npm` environments deploy from
     `main` only, and that Cloudflare Pages' production branch is `site`
     once the first publication has pushed it: an older workflow version
     dispatched from a branch would otherwise deploy or publish that
     branch's build.
   - Optionally, open an issue for the owner account's activity and put its
     number in `.github/guardrails.json`'s `ownerActivityIssue`.
   - Check that a branch can't carry a fork's workflow: as the agents'
     identity, push a branch at a fork pull request's commit that changes
     a workflow (a harmless one). If GitHub accepts it, delete the branch
     and note it in the threat model below.

Once step 2 is done, a blocked pull request needs your approving review on
GitHub, after your go typed in a session. The independent review still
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

- **A change merged with a warning** (ADR 0031, decision 3).
  - **What protects it:** its independent review, before the merge; the
    maintainer, told in the conversation; the next publication's review,
    whose summary lists every warning since the last one. Nothing an agent
    merges reaches the people using the site, the widgets or npm before a
    release the maintainer approves, once ADR 0031's part 3 and decision
    6's settings are in place.
  - **What is left:** what ADR 0031 accepts until then:
    - a workflow an agent merged could push `widgets-dist` with
      `GITHUB_TOKEN` (until step 3 of the setup) or the site;
    - the site still deploys on every push to `main`, and `/dev/` serves
      `main` on the released widgets' origin, so a change to the site's
      code, a widget's policy or what its build emits is live once merged;
    - **the check's own files are warnings:** `.github/workflows/guardrails.yml`,
      `.github/guardrails.json`, `.github/CODEOWNERS`, `scripts/guardrails/`
      (`codeowners.test.mjs` among them). A mistake there, merged with a
      warning, would lift decision 4's block for later pull requests: its
      review, and the next publication's, read it;
    - `.githooks/pre-push` runs `scripts/check-changeset.sh` and
      `scripts/check-agents-md.mjs` at a push from the maintainer's
      machine: a change to those is a warning, not a block (decision 4
      names `.githooks/`, not what it runs);
    - code merged into `main` runs in CI, with `main`'s `GITHUB_TOKEN`
      where a workflow asks for it, before any release.
- **A weakened install defence read as a warning.**
  - **What protects it:** the files where every change weakens one block
    by their path, in any case; the manifests, workspace and lockfile by
    their content, failing closed where the check can't read them
    (anything but plain top-level keys in `pnpm-workspace.yaml`, any
    setting it doesn't know, a lockfile outside pnpm's layout).
  - **What is left:** a defence the list doesn't name, merged as a
    warning: `packageManager` moved to an older pnpm, a `.yarnrc`, a
    script a lifecycle script runs by its path.
- **A check edited by the pull request it checks.**
  - **What protects it:** the checker and its configuration run and are
    read as `main`'s tip has them, never the pull request's. The workflow
    file runs as the pull request has it: a change to it is a warning,
    and a pull request that changes it to pass and also changes an
    `.npmrc`, a pnpmfile or `.githooks/` still needs the code owner's
    review, once the ruleset requires it.
  - **What is left:** such a pull request that blocks by content (a
    lifecycle script, a pnpm setting, a lockfile): it takes intent, and
    its review reads it. What its runs report elsewhere is a forged check,
    below.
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
    GitHub App holds `workflows`). Once step 2 of the setup is in place, a
    forged check lifts only what the check alone blocks: CODEOWNERS still
    requires the maintainer's review of an `.npmrc`, a pnpmfile and
    `.githooks/`. What it would let through: a lifecycle script, a pnpm
    setting, `minimumReleaseAge` or its exclusions, `allowBuilds`, a
    lockfile the registry doesn't vouch for, a symlinked manifest. That
    takes intent: the agents' rules, the workflow run in the Actions tab
    and the release review are what stop it.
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
    trigger changes `.github/`: a warning.
  - **What is left:** a blocked pull request that drops it can't be
    approved by a review's run; a push gives a fresh one.
- **A classifier fixed on `main` after a pull request's first run.**
  - **What protects it:**
    - `main` requires a branch to be up to date before it merges;
    - a run fails unless the merge commit it checks out merges into
      `main`'s tip now, so a review's run after `main` moved fails, and
      updating the branch gives a fresh run with the current classifier.
  - **What is left:** nothing. The cost: a pull request is updated, its
    CI runs again and a blocked pull request is approved again, whenever
    `main` moved before its merge.
- **A push to `widgets-dist` or `site` by anyone but the publication.**
  That includes an older workflow dispatched from an agent's branch,
  which pushes as `github-actions[bot]`.
  - **What protects it:** the ruleset takes pushes from the deploy key
    only, and only `main`'s `publish` job, through its environment, holds
    it.
  - **What is left:** until step 3 of the setup, the agents' rules, and
    what ADR 0031 accepts: a workflow an agent merged could push it.
- **The deploy key used elsewhere.** A write deploy key isn't held to the
  `workflows` permission: it could push a branch carrying a workflow that
  grants `checks: write`, and report a `guardrails-main` check for any
  commit.
  - **What protects it:** the key is in an environment for `main` alone,
    which only `release-widgets` names; it is checked out after the
    archive's check, for a push that runs nothing but git, and removed
    when the job ends. `main`'s code decides what that job
    runs.
  - **What is left:** a change to that job, merged with a warning: its
    review, and the next release's, read it.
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
  - **What protects it:** with anything more than what `release.yml`
    writes, it is read as any pull request, with a warning for each
    change; its release review reads what it ships, and the `npm`
    environment's approval is the release.
  - **What is left:** nothing more than for any warning. Its runs wait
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
