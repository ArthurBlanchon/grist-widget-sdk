---
name: catalog-upgrade
description: Move the dependencies of grist-widget-sdk's catalog widgets (and the rest of the workspace) to newer versions old enough to install, or take a Dependabot alert's fixed version, with the whole catalog checked in a real Grist and compared with its last releases. Use when the maintainer asks to upgrade or update the catalog's dependencies, for a dependency security fix, or after an SDK change that every widget builds with.
---

# Upgrade the catalog

Runs on the maintainer's brief, never on a schedule
([upkeep.md](../../../docs/operations/upkeep.md)). Dependabot opens no
pull request: the agent moves the versions itself.

**Merge authority:** a change to `pnpm-lock.yaml` or
`pnpm-workspace.yaml`, a dependency added or a major is sensitive
(`AGENTS.md`, "Who merges what"): the agent merges after one
[independent review](../../../docs/operations/independent-review.md),
posted and answered. What `ci.yml`'s `supply-chain` job blocks
([guardrails.md](../../../docs/operations/guardrails.md)) is the
maintainer's alone: never work around it.

**Read [untrusted input](../../../docs/operations/untrusted-input.md)
first.** A package's changelog is its authors' claim; the catalog's checks
in a real Grist judge the update.

## Rules

- **Never bypass pnpm's age check** ([ADR 0006](../../../docs/decisions/0006-dependency-age.md)):
  no `minimumReleaseAgeExclude` entry. A version installs once it is
  7 days old; a younger one waits, a security fix included. Sooner is the
  maintainer's call alone.
- **Patch and minor versions together; each major in its own pull
  request,** with its changelog read for breaking changes. A 0.x minor is
  a major.
- **Held by hand** (upkeep.md): TypeScript stays on 6 where its
  JavaScript API is used.
- **Oxlint is held to its patch versions (`~`)**: a minor can add rules. It
  moves everywhere at once: the catalog, the SDK, the CLI, the site and
  the template.
- **fumadocs moves as one,** in a pull request of its own:
  `fumadocs-core`, `fumadocs-mdx` and `fumadocs-typescript` with the
  `fumadocs-ui` alias (`npm:@fumadocs/base-ui@<version>` in
  `apps/www/package.json`). Moving the alias has been blocked by
  `supply-chain` (#246): it is the maintainer's. An update without the
  alias leaves fumadocs out.
- **An action** is pinned to the commit its tag names:
  `git ls-remote https://github.com/<owner>/<action> 'refs/tags/<tag>' 'refs/tags/<tag>^{}'`
  (the `^{}` line when there is one). That is a `.github/` change:
  sensitive.
- **No widget version is raised here.** An update reaches a widget at its
  release (`release-widgets`).

## Steps

1. **Branch from `main`.** List what moves: `pnpm outdated -r`.
2. **Raise the ranges** in the `catalog:` of `pnpm-workspace.yaml` and
   in the `package.json` files, then `pnpm install`. pnpm resolves under
   the age check: a version still too young stays out.
3. **Read what moves:** each package's changelog between the two
   versions, for breaking changes and security notes, and each new
   licence against [ADR 0015](../../../docs/decisions/0015-widget-licences.md).
4. **Run the touched packages' tests, `typecheck` and `lint`.** A change
   that ships in `grist-widget-sdk` or the template gets a changeset
   (`pnpm changeset`).
5. **Open the pull request:** Problem, Change (what moved, from and to),
   Verification, Tests kept. CI runs the whole catalog's static checks on
   a lockfile change (`scripts/ci/changes.mjs`): spec checks, typecheck,
   lint, tests, build, sizes. A red widget: fix it in a pull request of
   its own, merged first, or in this one when both must land together.
6. **The review,** then **the merge:** squash at the head
   `independent-review.md`'s step 5 names, then wait for `main`'s `ci`
   run on it, which puts each widget in a real Grist.
7. **Read the comparison with the last releases** in that run's `widgets`
   jobs' summaries. A routine update leaves every widget unchanged (the
   Gantt has a known floor of about 0.2 %, #299). Otherwise open the
   `-diff.png`: a change you can't call right, or a red run, is fixed or
   reverted at once, before any release.
