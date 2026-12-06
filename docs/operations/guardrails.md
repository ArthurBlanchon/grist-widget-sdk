# The guardrails and tests checks

[ADR 0028](../decisions/0028-continuous-delivery.md), step 2 (decisions 1
and 3): which pull requests are delivery, and which are guardrails that need
the maintainer's approval in GitHub. This page covers:

- what the two checks decide;
- how they run;
- the maintainer's setup;
- what the checks can't stop.

## What the checks decide

**`guardrails`**, from `scripts/guardrails/classify.mjs`.

A pull request is **delivery** when both hold:

- its author is the agents' identity or `dependabot[bot]`, as listed in
  `.github/guardrails.json`, and its head branch is in this repository;
- it changes only the following:
  - `widgets/<slug>/src/`, for a widget the base has.
  - `widgets/_shared/`, except for:
    - `vite.ts` and what it imports;
    - `testing.ts`;
    - `csp.*`;
    - `plugin-api*`;
    - `components.json`;
    - `_shared`'s own `package.json` (outside its ranges), `eslint.config.*`
      and `tsconfig*.json`. These three are stricter than the ADR's list:
      they set how every widget is built and checked.
  - `packages/*/src/` and `packages/*/tests/`, except for the CLI's
    security modules (`protect`, `deploy`, `age-exceptions`,
    `release-check`, `verify-release`, `upgrade`) and what they import.
  - The template's `src/`.
  - A widget's `SPEC.md` that keeps every `**AC-n**`.
  - Added `.changeset/*.md` files.
  - `apps/www/content/`, `docs/` outside `decisions/` and `operations/`,
    and `catalog/`.
  - `TODO.md`, when lines are only removed.
  - Dependency ranges (`scripts/guardrails/deps.mjs`):
    - In a `package.json`: an existing dependency's range, moved to another
      plain range or `catalog:`, with nothing else changed.
    - In `pnpm-workspace.yaml`: a catalog entry's range, with nothing else
      changed.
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

A pull request that changes a `version` in any `package.json` fails, whatever
the approval, unless its author is in `releaseAuthors`: the Version Packages
pull request's author, `github-actions[bot]`.

**`tests`**, from `scripts/guardrails/tests-check.mjs`. It is static and
compares the head with the base. It fails when:

- a test file gains a skipping or failing marker;
- the changed test files hold fewer test calls;
- a widget the pull request touches has a criterion that no test names.

## How they run

`.github/workflows/guardrails.yml` runs on `pull_request_target`, so the
workflow and its scripts run as `main` has them. The pull request is only
data:

- its metadata and reviews come from the API;
- its commits are fetched as git objects and read with `git cat-file`.

Nothing in it is checked out, installed or run.

The workflow has three jobs:

- **`compute`** holds a read-only token and computes both results.
- **`guardrails`** and **`tests`** are named as `main`'s ruleset requires
  them. Each is red unless its result is a success, and a missing result
  fails.

After a review, `review-relay.yml` runs, and its run starts `rerun` from the
default branch. `rerun` waits for the reviewed commit's latest `guardrails`
run to finish, then re-runs it, so the checks read the reviews again.

GitHub Actions reports the checks itself, with no App. Nothing else can
report a check of those names from GitHub Actions:

- the agents can't change a workflow, since they hold no `workflows`
  permission;
- no workflow grants `checks: write` or `statuses: write`, and every
  workflow sets its permissions at the top. `credential-jobs.test.mjs`
  holds this.

`main` requires the checks from GitHub Actions, so a commit status of the
same name doesn't count.

**`widgets-dist`** is pushed only by `deploy-apps.yml`'s `release-widgets`
job. Before it pushes, that job reads GitHub's activity log for the branch:

- every push must be by `github-actions[bot]`, or a commit the maintainer
  listed in `widgetsDistAccepted` in `.github/guardrails.json`;
- otherwise every release and deploy stops.

A ruleset can't name GitHub Actions alone as the branch's pusher, so the job
checks this itself.

**`owner-actions.yml`** adds every push and review made by the owner account
to the issue labelled `owner-activity`.

## The maintainer's setup

Two steps, with no App or secret to create.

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
   - `.github/guardrails.json` names the agents' identity and the
     maintainer.
   - From then on, a pull request that changes `.github/workflows/` can't
     be pushed by an agent: the agents prepare it, and you push the branch
     they hand you.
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
   - `main` requires `gate`, `guardrails` and `tests` from GitHub Actions,
     with no bypass;
   - `widgets-dist` and `gh-pages` can't be deleted or force-pushed.

Once step 2 is done, a guardrail pull request needs your approving review
on GitHub instead of a go typed in a session. The independent review still
comes first ([independent-review.md](./independent-review.md)), until step 3
of the ADR makes it a check.

## What the checks can't stop

The threat model of step 2.

- **A guardrail with the wrong label.**
  - **What protects it:** the delivery list is short and positive. Every
    path not on it is a guardrail, including any new file outside the
    listed directories.
  - **What is left:** delivery code still runs once merged:
    - in the site build;
    - in a widget;
    - from npm, in people's projects.

    The automated review (step 3), the waits (step 6), and decision 2
    (credentials never meet merged code) bound it.
- **A guardrail check edited by the pull request it checks.**
  - **What protects it:** the workflow and its scripts run as `main` has
    them, and a change to `scripts/`, `.github/` or `.github/guardrails.json`
    is itself a guardrail.
  - **What is left:** nothing, as long as only the owner holds the
    `workflows` and `administration` permissions.
- **A forged check.**
  - **What protects it:** `main` takes the checks only from GitHub Actions.
    The only Actions jobs of those names are this workflow's, and no
    workflow holds `checks: write` or `statuses: write`.
  - **What is left:** a workflow that grants either. It would be a
    guardrail change, and the test refuses it.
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
  - **What protects it:** the approval must be of the head commit, and
    every push recomputes the check.
  - **What is left:** nothing.
- **The review relay removed or changed by a pull request.**
  - **What protects it:** only the relay's run reaches the check. The
    re-run reads the reviews from the API again.
  - **What is left:** the check doesn't re-run and stays red. A re-run from
    the Actions tab, or the next push, brings it back.
- **A push to `widgets-dist` by an agent's token.**
  - **What protects it:** the release job reads who pushed, and stops
    every release and deploy until the maintainer has looked.
  - **What is left:** what was pushed stays on the branch until then. The
    released site isn't rebuilt from it in the meantime.
- **A Version Packages pull request changed by an agent's push.**
  - **What protects it:** its changelogs aren't delivery, so it always
    needs the maintainer's approval of its head commit.
  - **What is left:** nothing more than for any guardrail.
- **A test made weaker but not fewer.**
  - **What protects it:** nothing here: `tests` counts calls and markers.
  - **What is left:** the review's (ADR 0028, decision 4).
- **The owner's token left on an agent surface.**
  - **What protects it:** `owner-actions.yml` reports every push and review
    the owner account makes.
  - **What is left:**
    - a push that deletes the workflow from its own branch goes unreported;
    - the owner account's security log still shows it.
- **An outside contribution re-pushed by an agent as its own.**
  - **What protects it:** nothing here: the author is the agents'
    identity.
  - **What is left:** the review's (ADR 0028, Consequences).
