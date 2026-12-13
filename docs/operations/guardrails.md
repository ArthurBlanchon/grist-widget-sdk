# The guardrails and tests checks

[ADR 0028](../decisions/0028-continuous-delivery.md), step 2 (decisions 1
and 3), amended by [ADR 0031](../decisions/0031-publication.md): which
pull requests are delivery, which get a warning (anything else, which an
agent merges after an independent review), and the one thing that blocks
until the maintainer approves it in GitHub: a weakened install defence.
This page covers:

- what the two checks decide;
- how they run;
- what the checks can't stop.

What they rest on outside the files (the rulesets, the environments, the
agents' identity) is in [the maintainer's setup](./maintainer-setup.md).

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
    hosts its policy allows: a warning, read again by the widget's release
    review), and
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

`ci.yml`'s `supply-chain` job fails on the same list
(`scripts/guardrails/supply-chain.mjs`, `main`'s copy reading the pull
request as data), and `gate` needs it ([ADR 0034](../decisions/0034-the-solo-factory.md)).
Once `main`'s ruleset requires `gate` alone
([maintainer-setup.md](./maintainer-setup.md), "The rulesets"), a block
is a red `gate`, and the maintainer merges it, after their go, with the
ruleset's bypass (the admin role's, in a pull request only), which the
agents' identity doesn't have. The maintainer applies that ruleset right
after `supply-chain` reaches `main`: until then, the approval below turns
`guardrails-main` green but not `gate`, so a block waits (or the
maintainer lifts the ruleset for it).

The checker is `main`'s, but the job that runs it is the pull request's
own `ci.yml`: a change to `ci.yml` is what the independent review of a
sensitive pull request reads for it. `gate` fails on a pull request
unless `supply-chain` succeeded, so a job skipped by mistake fails
closed, and `scripts/ci/supply-chain-job.test.mjs` pins the job.

Keeping or tightening these is free. A block passes once the maintainer's
latest decisive review (approve, or request changes) approves its head
commit, after their go: a new push needs a new approval. Its warnings
stay listed beside it.

**A block, once approved.** The approval's own run reports a green
`guardrails-main`, but GitHub keeps counting the red ones of the pull
request's earlier `pull_request` runs on the same head beside it, so the
pull request stays blocked (seen on #227 and #246, 2026-12-12). So the
approval's run, once its checks are green, re-runs each of those red runs
in full (its `rerun` job): each reads the reviews again and turns green
(first done on #246, 2026-12-13).
The agent reads that job before merging. It warns when it couldn't re-run
a run (a fork's pull request gets a read-only token): then the agent
re-runs it itself (`gh api -X POST repos/<owner>/<repo>/actions/runs/<id>/rerun`),
in full, never its failed jobs alone, which reuse the result `compute`
worked out before the approval. It warns when a re-run stays red: a
re-run checks out its first run's merge commit, so once `main` has moved
since that run, it fails. Then the branch is updated, and the maintainer
approves the new head. A `rerun` skipped on an approval (a reviewer outside
the owner, members and collaborators) re-ran nothing: the agent re-runs
the red runs itself, as above.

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
- a widget the pull request touches has a criterion that no test names
  and its spec doesn't say has none, with where its proof is
  (`(no test: <why>; proof: <where>)`,
  [ADR 0032](../decisions/0032-tests-keep-bar.md)).

A test removed on purpose (an SDK major dropping names, a criterion
retired, calls folded into one `it.each`) says why on the pull request,
and its independent review weighs it. A test is never skipped, deleted or
weakened to get green (`AGENTS.md`).

## How they run

`.github/workflows/guardrails.yml` runs on `pull_request`, for a pull
request into `main`, and on `pull_request_review`. It uses no privileged
trigger: it runs from the pull request's merge commit, with no secret and a
read-only token, apart from `rerun`'s `actions: write`, which it uses only
to re-run runs of this workflow. The pull request is data:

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
  else, and `main`'s ruleset requires the code owner's review there,
  whatever the checks say. GitHub reads CODEOWNERS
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
rulesets only ([the maintainer's setup](./maintainer-setup.md)).

The workflow has four jobs:

- **`compute`** holds a read-only token and computes both results.
- **`guardrails-main`** and **`tests-main`** are named as `main`'s ruleset
  requires them. Each passes on a success or a warning (`neutral`, with a
  warning annotation), is red on a failure, and a missing result fails.
- **`rerun`** runs only on an approving review by the repository's owner,
  a member or a collaborator (its `author_association`: anyone may approve
  a public pull request), once both are green. On a personal account's
  repository that is who has write access; on an organization's, a member
  or a read-only collaborator counts too. Its token holds `actions: write`, which
  could also cancel or delete runs, their logs, artifacts and caches, and
  dispatch workflows; it runs nothing but `gh api`, and only re-runs the
  head's red `pull_request` runs of this workflow, as "A block, once
  approved" says above.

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
latest `pull_request` run of the pull request into `main` in full, or push to it.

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

**A passing `guardrails-main` isn't merge authority.** `AGENTS.md`'s "Who
merges what" decides, and only it: not the check's result, nor a reading of
whether the setup is in place. A warning needs an independent review
before an agent merges; a release needs its release review, and the
maintainer's approval of its environment is the release; a block needs
the maintainer's go, then their approving review in GitHub
([ADR 0031](../decisions/0031-publication.md)).

## What the checks can't stop

The threat model of the checks, with the setup in place
([the maintainer's setup](./maintainer-setup.md)).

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
    release the maintainer approves: `main` is live only on the dev origin.
  - **What is left:**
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
      its range (or an override) allows; a peer named only in
      `peerDependenciesMeta`, as optional, allows any version, as npm and
      pnpm read it.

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

    **The agents' identity can push one** (the Claude GitHub App holds
    `workflows`, accepted for good: [the maintainer's setup](./maintainer-setup.md)).
    A forged check lifts only what the check alone blocks: CODEOWNERS still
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
  - **What is left:** the deploy key's own use, below.
- **The deploy key used elsewhere.** A write deploy key isn't held to the
  `workflows` permission: it could push a branch carrying a workflow that
  grants `checks: write`, and report a `guardrails-main` check for any
  commit.
  - **What protects it:** the key is in an environment for `main` alone,
    which only `publish.yml`'s `publish` job names; it is checked out after the
    archive's check, for a push that runs nothing but git, and removed
    when the job ends. `main`'s code decides what that job
    runs.
  - **What is left:** a change to that job, merged with a warning: its
    review, and the next release's, read it.
- **An older workflow version dispatched from a branch** (its file as that
  branch has it, which needs no `workflows` permission when the branch
  starts from an old commit).
  - **What protects it:**
    - it can't push `main`, `widgets-dist`, `site` or `gh-pages` (rulesets);
    - it can't publish to npm or the site: `npm` and `publication` take
      `main` only, and each has the maintainer as its reviewer;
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
    refuses such a push without the `workflows` permission is still to check
    ([the maintainer's setup](./maintainer-setup.md)).
  - **What is left:** if GitHub accepts it, the agents' rule alone, until
    the repository moves to an organization, whose rulesets can require
    workflows (ADR 0028, decision 1).
- **A test made weaker but not fewer.**
  - **What protects it:** nothing here: `tests` counts calls and markers.
  - **What is left:** the release review (ADR 0029, decision 3): until
    then, nothing reads it on `main`.
- **The owner's token left on an agent surface.**
  - **What protects it:** the account's security log on GitHub, which
    the maintainer reads. `owner-actions.yml`, which reported each push
    and review of the owner account to an issue, was removed
    ([ADR 0034](../decisions/0034-the-solo-factory.md): nothing runs on a
    schedule or files reports nobody reads).
  - **What is left:** a push or review made with the owner's token is
    no longer reported in the repository.
- **An outside contribution re-pushed by an agent as its own.**
  - **What protects it:** nothing here: the author is the agents'
    identity.
  - **What is left:** the release review (ADR 0029, decision 3): until
    then, nothing reads it on `main`.
