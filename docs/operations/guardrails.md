# The install's defences, and what holds main

Nothing in an install may run or arrive unchecked on the maintainer's
machine, the agents' or CI's ([ADR 0006](../decisions/0006-dependency-age.md),
[ADR 0034](../decisions/0034-the-solo-factory.md)). One CI job holds that
on every pull request; the rulesets and environments hold the rest. The
setup behind them is in [the maintainer's setup](./maintainer-setup.md).

## What blocks

`ci.yml`'s `supply-chain` job fails on a pull request that:

- changes an `.npmrc` (anywhere, any case), a pnpmfile (`.pnpmfile.*`,
  code pnpm runs at every install) or `.githooks/` (the root's `prepare`
  makes them git's hooks);
- adds or changes a lifecycle script in a `package.json` (`preinstall`,
  `install`, `postinstall`, `prepare`, `prepack`, `prepublishOnly`,
  `dependencies`, `pnpm:devPreinstall`, and the pre and post scripts of
  install, prepare, publish, pack, uninstall, version, shrinkwrap), or its
  `pnpm` field, a new manifest included;
- in `pnpm-workspace.yaml`, lowers, removes or garbles
  `minimumReleaseAge`; adds a package to `minimumReleaseAgeExclude`,
  `allowBuilds` or `onlyBuiltDependencies`; changes any setting other than
  `packages`, `catalog`, `catalogs` and `overrides`; adds or removes the
  file;
- in `pnpm-lock.yaml`, uses a layout the check can't read, changes a
  section of settings other than `overrides`, or adds or changes a package that isn't a registry
  version resolved by integrity, whose integrity isn't the registry's,
  younger than `minimumReleaseAge`, or that its dependent doesn't declare
  on the registry; or adds a lockfile anywhere (a nested lockfile changed
  is read as any file: none is installed from);
- turns a manifest, workspace or lockfile into a symlink or a submodule.

Keeping or tightening any of these is free. The code is
`scripts/guardrails/install.mjs` and `deps.mjs`, with their tests; they
read the change as text and ask the registry, and run none of it.

## How it runs

- The job checks out the pull request's merge commit and runs
  `scripts/guardrails/supply-chain.mjs` **as `main`'s tip has it** (the
  first parent), never the pull request's: a change to the checker is
  judged by the one on `main`.
- `gate` fails on a pull request unless `supply-chain` succeeded, so a job
  skipped by mistake fails closed. `scripts/ci/supply-chain-job.test.mjs`
  pins both.
- The job itself is the pull request's own `ci.yml`: a pull request that
  edits it could turn it off. That is why `.github/` is sensitive
  (`AGENTS.md`), and why `.github/CODEOWNERS` gives the maintainer the
  three paths where every change blocks: `main`'s ruleset requires the
  code owner's review there, whatever the checks say.

A block is a red `gate`. Only the maintainer merges past it, with the
ruleset's bypass (the admin role's, in a pull request only), which the
agents' identity doesn't have.

## What holds main and the published branches

- **`main`** (`scripts/guardrails/rulesets.mjs main`): a pull request,
  `gate` from GitHub Actions, up to date with `main`, the code owner's
  review on CODEOWNERS' paths (dismissed by a push), no deletion, no force
  push. No workflow grants `checks: write` or `statuses: write`, and each
  sets its permissions at the top (`scripts/ci/credential-jobs.test.mjs`).
- **`widgets-dist`, `site` and `gh-pages`** take pushes only from the
  deploy key, held by the `publication` environment for `main` alone and
  named only by `publish.yml`'s `publish` job. The archives are checked
  with no credential (`release-check.mjs`, `publication-check.mjs`)
  before the key is checked out for a push that runs nothing but git.
- **npm** publishes only from `release.yml`'s `publish` job, in the `npm`
  environment, over OIDC.

## What is left

- **A malicious package still unreported after `minimumReleaseAge`**
  (seven days): the registry vouches for it.
- **A workflow pushed to a branch here** (the agents' identity holds
  `workflows`) runs where it is pushed and could report a `gate` check on
  that branch's head. It can't merge without its own review as a
  `.github/` change, can't publish (`npm` and `publication` take `main`
  only, with the maintainer as reviewer), and can't push `main` or the
  published branches. The agents' rules and the release review stop the
  rest.
- **A ref made at a fork's commit** would run that fork's workflows here:
  agents never make one ([untrusted-input.md](./untrusted-input.md)).
