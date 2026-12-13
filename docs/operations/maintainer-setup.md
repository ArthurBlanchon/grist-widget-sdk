# The maintainer's setup

> What the maintainer set up outside the files, and how to set it up
> again. Only they change any of it: agents read it.

## The agents' identity

- **Agents work as `ai-agent-b`,** with `write` access. The owner
  account's tokens are out of every agent surface (cloud and local
  sessions, browser agents, the claude.ai GitHub integration), so an
  approval in `ArthurBlanchon`'s name is the maintainer's own.
- **The Claude GitHub App holds `workflows`,** accepted for good: no other
  App ([ADR 0034](../decisions/0034-the-solo-factory.md)). A workflow
  change is sensitive (`AGENTS.md`); the `npm` and `publication`
  approvals remain the gate.
- **`CHANGESET_PUSH_TOKEN` stays unset**, and no workflow runs on
  `pull_request_target`.

## The rulesets

Both come from `scripts/guardrails/rulesets.mjs`
([guardrails.md](./guardrails.md)). To apply them again, with your `gh`:

```bash
repo=ArthurBlanchon/grist-widget-sdk
node scripts/guardrails/rulesets.mjs main | gh api -X PUT "repos/$repo/rulesets/27233082" --input -
node scripts/guardrails/rulesets.mjs branches | gh api -X PUT "repos/$repo/rulesets/29356374" --input -
```

- **`main`** (27233082): `gate` from GitHub Actions, not required up
  to date with `main` (pull requests merge one after another on their own
  `gate`); the code owner's review on `.github/CODEOWNERS`' paths, dismissed
  by a push; no deletion, no force push; the admin role's bypass, in a
  pull request only, which is how you merge a weakened install defence
  you accept. Keep `main`'s rules in rulesets, never in classic branch
  protection.
- **`widgets-dist`, `site`, `gh-pages`** (29356374): only a deploy key
  creates, updates, deletes or force-pushes them. A direct change
  (withdrawing a version) is yours: lift the ruleset for it.

To check `main`'s after a change: a pull request changing
`.githooks/pre-push` must get a red `gate`, "Code owner review required",
and `current_user_can_bypass: never` for the agents' identity; then close
it (last done with #270).

## Settings, environments, variables

- **Head branches are deleted once merged** (Settings → General).
- **`MAINTAINER`** and **`RELEASE_AGENT`** (Settings → Secrets and
  variables → Actions → Variables): your login, and `ai-agent-b`.
  `release.yml` and `publish.yml` refuse a run, or a re-run, anyone else
  launches; `RELEASE_AGENT` unset, only you launch. Only you can set
  them.
- **`publication`**: `main` only; you as required reviewer, "Prevent
  self-review" off; holds
  `SITE_DEPLOY_KEY`, the repository's only write deploy key.
- **`npm`**: `main` only, the same reviewer, self-review off. Each
  package's Trusted Publisher names it.
- **`github-pages`**: no reviewer; Pages deploys only what a publication
  pushed.
- **`template-canary`**: the branch `main` only, no reviewer; holds
  `TEMPLATE_CANARY_DEPLOY_KEY`, `grist-widget-template`'s deploy key. No
  repository secret.
- **Dependabot:** alerts on, version and security updates off.

Approve a run only at the commit the release review read, after its
brief.

## The hosts

- **GitHub Pages:** branch `site`, folder `/docs`, custom domain empty.
- **Cloudflare `gristwidgets-prod`** (gristwidgets.com): production
  branch `site`, no build command, output `root`, no previews.
- **Cloudflare `gristwidgets-dev`** (dev.gristwidgets.com): production
  branch `main`, build `pnpm install --frozen-lockfile && SITE_TARGET=dev node scripts/build-site.mjs`,
  output `site`, every branch as a preview.

## Forking the factory

`git grep -lE "ArthurBlanchon|gristwidgets\.com|arthurblanchon\.github\.io"`
(changelogs aside) finds what names this owner: `CODEOWNERS`, `SITE_URL`
and `DEV_URL`'s defaults, the packages' and the
template's URLs, the "Report a problem" link. npm's names are taken: a
fork renames both packages or publishes none. Then this page again, with
new ruleset ids, and the tests.

## Still to check

Whether GitHub accepts a branch pushed at a fork pull request's commit
that changes a workflow. Until checked, agents never make a ref of a
commit someone else wrote ([untrusted-input.md](./untrusted-input.md)).
