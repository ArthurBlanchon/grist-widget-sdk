# The maintainer's setup

> Read this to know what the maintainer set up outside the repository's
> files (GitHub's settings, the hosts), or to set it up again. Only the
> maintainer can change any of it: agents read it, and never act on these
> settings ([ADR 0031](../decisions/0031-publication.md), decision 6).

All of it was in place on 2026-12-12 but `main`'s ruleset, which is still
to apply ("What is left", below). No GitHub App beyond Claude's, and one
deploy key.

## The agents' identity

- **The owner account's tokens are out of every agent surface:**
  - cloud sessions;
  - local Claude Code;
  - browser and computer-use agents;
  - the claude.ai GitHub integration.
  
  The maintainer did this on 2026-12-12. An agent never acts as
  `ArthurBlanchon`, so an approval in that name is the maintainer's own.
- **The agents work as `ai-agent-b`,** with `write` access only.
  `.github/guardrails.json` names it, and the maintainer.
- **The Claude GitHub App holds `workflows`,** so the agents' pushes may
  add or change a workflow. This is accepted for good: the maintainer's
  direction of 2026-12-06 is that no other App be created. Such a change
  merges with a warning, and its runs can report a check of any name (see
  [guardrails.md](./guardrails.md), "A forged check"). The approvals of
  `publication` and `npm` remain the gate.
- **The secret `CHANGESET_PUSH_TOKEN` stays unset**
  ([releasing.md](./releasing.md)). A token with `workflows` would be a
  second identity holding it, and the Version Packages pull request must
  come from `github-actions[bot]`, on `changeset-release/main`.
- **No Actions policy is needed.** No workflow runs on
  `pull_request_target`, which GitHub blocks by default on public
  repositories since 2026-12-02. Leave that block in place.

## The rulesets

Both come from `scripts/guardrails/rulesets.mjs`. To apply them again,
with your own `gh`:

```bash
repo=ArthurBlanchon/grist-widget-sdk
node scripts/guardrails/rulesets.mjs main \
  | gh api -X PUT "repos/$repo/rulesets/27233082" --input -
node scripts/guardrails/rulesets.mjs branches \
  | gh api -X PUT "repos/$repo/rulesets/29356374" --input -
```

- **`main`** ("Protect default(main) branch", 27233082):
  - `gate`, `guardrails-main` and `tests-main` are required from GitHub
    Actions, with no bypass, on a branch up to date with `main`;
  - the code owner's review is required for the paths `.github/CODEOWNERS`
    gives the maintainer (a weakened install defence), and a push
    dismisses it;
  - no deletion and no force push.
  
  Keep `main`'s rules in rulesets only, never in classic branch protection:
  the check reads `rules/branches`.

  **Not applied yet.** On 2026-12-12, `main`'s ruleset was still the one
  of 2026-11-13: it requires `gate` alone, on a branch that needn't be up
  to date, and no code owner's review. Until the command above is run,
  neither the two checks nor that review are enforced on `main`, and
  `AGENTS.md`'s "Who merges what" alone decides.
- **`widgets-dist`, `site` and `gh-pages`** (29356374): no one creates,
  updates, deletes or force-pushes them but a deploy key ("Deploy keys",
  always allowed, and nothing else in its bypass list). `gh-pages` is not
  used and stays shut. A direct change to one of these branches (withdrawing
  a version, say) is the maintainer's: they lift the ruleset for it.

To check `main`'s once, as the agents' identity, after a change to its
ruleset:
1. Open a pull request that changes `.githooks/pre-push` (a comment will
   do). GitHub must block its merge with "Code owner review required".
   Then close it.
2. Approve a blocked pull request. The `guardrails-main` and `tests-main`
   of the review's run must land on its head commit and count as the
   latest there.

## The publication and npm

- **`publication`** (Settings → Environments):
  - deployment branches: `main` only;
  - the maintainer is its required reviewer, with "Prevent self-review" on;
  - it holds the secret `SITE_DEPLOY_KEY`, the private half of the
    repository's only deploy key with write access.
  
  `publish.yml` names it only for a push that raises the site's version.
  Approve only the run of the publication's own merge commit. With
  "Prevent self-review", a run your account starts (your own merge, a
  re-run) can't be approved, so publication pull requests are merged by
  the agents' identity.
- **`npm`:** the same reviewer. It takes `main` only. The Version
  Packages pull request is merged by the agents' identity, and its run
  approved only for that merge commit.
- **`github-pages`** has no reviewer: Pages deploys only what a
  publication pushed to `site`.
- **The old `widgets-dist` environment and its `WIDGETS_DIST_DEPLOY_KEY`**
  are gone.
- **`TEMPLATE_CANARY_DEPLOY_KEY`** (a repository secret) is the key the
  template canary pushes with, to a repository of its own: its public half
  is not on this repository.

## The hosts

- **GitHub Pages:** deploys from the branch `site`, folder `/docs`.
- **Cloudflare, production** (`gristwidgets-prod`, gristwidgets.com):
  - production branch `site`;
  - no build command;
  - output directory `root`;
  - no preview deployments.
- **Cloudflare, dev** (`gristwidgets-dev`, `dev.gristwidgets.com`):
  - builds `main`, and each branch as a preview;
  - `SITE_TARGET=dev`, so it never waits for a release and nothing on it is
    indexed (`scripts/site/targets.mjs`).

The older Cloudflare projects are deleted.

## What is left

- **Apply `main`'s ruleset** (the first command above), then check it once
  as below.
- **Whether a branch can carry a fork's workflow.** As the agents'
  identity, push a branch at a fork pull request's commit that changes a
  workflow (a harmless one). If GitHub accepts it, delete the branch and
  note it in [guardrails.md](./guardrails.md)'s threat model. Until then
  the agents' rule holds: they never make a ref of a commit someone else
  wrote ([untrusted-input.md](./untrusted-input.md)).
- **Optionally,** open an issue for the owner account's activity and put
  its number in `.github/guardrails.json`'s `ownerActivityIssue`.
