# The maintainer's setup

> Read this to know what the maintainer set up outside the repository's
> files (GitHub's settings, the hosts), or to set it up again. Only the
> maintainer can change any of it: agents read it, and never act on these
> settings ([ADR 0031](../history/decisions/0031-publication.md), decision 6).

All of it was in place on 2026-12-12, `main`'s ruleset last (checked on
#227). No GitHub App beyond Claude's, and one deploy key.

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
  second identity holding it.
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
  - `gate` alone is required from GitHub Actions, on a branch up to date
    with `main` ([ADR 0034](../decisions/0034-the-solo-factory.md)). It needs
    `ci.yml`'s `supply-chain` job, which fails what weakens an install
    ([guardrails.md](./guardrails.md));
  - the one bypass is the admin role's (you; the agents' identity has
    `write`), in a pull request only: how you merge a weakened install
    defence you accept, after your go. Any credential of your account
    holds it, which is why none reaches an agent ("The agents' identity");
  - the code owner's review is required for the paths `.github/CODEOWNERS`
    gives the maintainer (a weakened install defence), and a push
    dismisses it;
  - no deletion and no force push.
  
  Keep `main`'s rules in rulesets only, never in classic branch protection:
  the check reads `rules/branches`.
- **`widgets-dist`, `site` and `gh-pages`** (29356374): no one creates,
  updates, deletes or force-pushes them but a deploy key ("Deploy keys",
  always allowed, and nothing else in its bypass list). `gh-pages` is not
  used and stays shut. A direct change to one of these branches (withdrawing
  a version, say) is the maintainer's: they lift the ruleset for it.

Apply it as soon as the pull request that adds `supply-chain` merges.
Until then, `main` still requires `guardrails-main` and `tests-main` too,
with no bypass: a blocked pull request can't merge even once approved
(`gate` stays red), unless you lift the ruleset for it. `guardrails.yml`
stays until a later pull request removes it.

To check `main`'s once, as the agents' identity, after a change to its
ruleset:
1. Open a pull request that changes `.githooks/pre-push` (a comment will
   do). Its `supply-chain`, then `gate`, must fail, and GitHub must block
   its merge ("Code owner review required", and the failing `gate`),
   with no bypass offered to the agents' identity
   (`gh api repos/<repo>/rulesets/27233082 --jq .current_user_can_bypass`
   reads `never`). Then close it.

Done with the earlier rules on 2026-12-12 with #227: GitHub requested the
code owner's review and kept it blocked.

## The repository's settings

- **Head branches are deleted once merged** (Settings → General →
  "Automatically delete head branches"; on since 2026-12-12). A pull
  request's branch goes with its merge, so no agent deletes one (the
  proxy refuses it). To set it again:
  `gh api -X PATCH repos/ArthurBlanchon/grist-widget-sdk -F delete_branch_on_merge=true`.

## The publication and npm

The maintainer launches both (ADR 0034): `release.yml` and `publish.yml`
run only on their dispatch, at the commit the agent names.

- **The variable `MAINTAINER`** (Settings → Secrets and variables →
  Actions → Variables): the maintainer's login. Each workflow's first job
  fails in seconds for a run anyone else launches or re-runs. Unset, every
  run fails there. Only the owner can set a variable on a repository of a
  personal account, so the agents' identity can't change it; nor an
  environment's, which would take precedence in its jobs. To set it:
  `gh api -X POST repos/ArthurBlanchon/grist-widget-sdk/actions/variables -f name=MAINTAINER -f value=<login>`.
- **`publication`** (Settings → Environments):
  - deployment branches: `main` only;
  - the maintainer is its required reviewer, with "Prevent self-review"
    **off**: the run is the maintainer's own, so they approve it on the
    run's page, right after launching it;
  - it holds the secret `SITE_DEPLOY_KEY`, the private half of the
    repository's only deploy key with write access.

  `publish.yml` names it only for a commit that raises the site's version.
  Launch and approve only a run at the publication's own merge commit.
- **`npm`:** the same reviewer, "Prevent self-review" off too. It takes
  `main` only. Launch and approve only a run at the release pull
  request's merge commit.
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

## Forking the factory

The owner is written where it is used, not set in one place. The site's
production and dev URLs are the repository variables `SITE_URL` and
`DEV_URL` ([site-deploy.md](./site-deploy.md#another-host)). Whoever forks
it to run a factory of their own:

1. **Finds every place that names them:** `git grep -l ArthurBlanchon`
   and `git grep -lE "gristwidgets\.com|arthurblanchon\.github\.io"`,
   changelogs aside (they are history). Among them, what decides
   behaviour (not a complete list: the grep is):
   - `.github/guardrails.json` (the maintainer, the agents' account) and
     `.github/CODEOWNERS` (the maintainer): the `guardrails` check and
     its tests read them;
   - the hosts: the variables `SITE_URL` and `DEV_URL`, and the dev
     host's own build environment (site-deploy.md, "Another host"); the
     defaults left when they are unset (`scripts/site/targets.mjs`,
     `scripts/widgets/catalog.mjs`, `scripts/build-site.mjs`,
     `apps/www/lib/shared.ts`) and `ci.yml`'s comments name this
     repository's;
   - the six reference widgets the `real-widgets` job checks
     (`scripts/real-widgets/list-widgets.mjs`), which are the owner's
     repositories;
   - the packages' `repository` and `homepage`, the URLs the CLI prints
     (`packages/create-grist-widget/src/`) and the SDK shows
     (`packages/core/src/app/chrome/local-dev-page.tsx`), and the
     template's (`templates/grist-widget-template-vite/`), which every
     scaffold carries;
   - each catalog widget's "Report a problem" link
     (`widgets/_shared/report.mjs`).
   The rest (`AGENTS.md`, the skills, the docs' `gh api` commands) names
   the repository in commands: change it so agents act on the fork.
2. **Publishes to npm under other names, or not at all:**
   `grist-widget-sdk` and `create-grist-widget` are taken. A fork that
   only builds catalog widgets needs no npm release; one that publishes
   renames both packages, their imports and the template's dependencies,
   and sets up npm's trusted publishing for `release.yml` and its `npm`
   environment.
3. **Sets up this page again** in its own repository and hosts: the
   agents' account, the rulesets (`scripts/guardrails/rulesets.mjs`
   writes them; a new repository creates them with `POST` and gets its
   own ids), the `publication` and `npm` environments and their reviewer,
   the deploy key, Pages, and the Cloudflare projects or none.
4. **Checks the result:** `pnpm install`, `pnpm test`, the CLI's tests
   (`pnpm --filter create-grist-widget test`), `pnpm check:widgets`, `pnpm check:agents-md`, and the scripts' suites
   (`node --test scripts/guardrails/*.test.mjs scripts/ci/*.test.mjs
   scripts/widgets/*.test.mjs scripts/release/*.test.mjs
   scripts/site/*.test.mjs`), which hold `guardrails.json` and
   `CODEOWNERS` to each other.

## What is left

- **Whether a branch can carry a fork's workflow.** As the agents'
  identity, push a branch at a fork pull request's commit that changes a
  workflow (a harmless one). If GitHub accepts it, delete the branch and
  note it in [guardrails.md](./guardrails.md)'s threat model. Until then
  the agents' rule holds: they never make a ref of a commit someone else
  wrote ([untrusted-input.md](./untrusted-input.md)).
