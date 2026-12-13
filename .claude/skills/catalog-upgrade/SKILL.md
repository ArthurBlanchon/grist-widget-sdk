---
name: catalog-upgrade
description: Take a dependency or SDK update across every catalog widget of grist-widget-sdk - the week's Dependabot pull request or a new grist-widget-sdk on main - with the whole catalog checked in a real Grist and compared with its last releases. Use when asked to upgrade the catalog's dependencies, to land the week's Dependabot update, or after an SDK change that every widget builds with.
---

# Upgrade the catalog

**Merge authority:** [`AGENTS.md`](../../../AGENTS.md)'s "Who merges what"
([ADR 0031](../../../docs/decisions/0031-publication.md)). An existing
dependency's range moved merges as the agent's once green. Whatever the
`guardrails` check warns about (a new dependency, an override, a lockfile
change it can't read as a plain move, a major of what builds or checks)
merges as the agent's after an
[independent review](../../../docs/operations/independent-review.md),
with each warning written on the pull request and told to the
maintainer. What builds or checks goes by its role and whatever field
lists it: what runs when building, checking or packing (vite,
`@vitejs/plugin-react`, `@tailwindcss/vite`, `tailwindcss`, `shadcn`,
TypeScript, ESLint and its plugins, Vitest, the CLIs), and the root's and
the site's (Next, Fumadocs); `_shared` lists several of these under
`dependencies`, build tools all the same
(`scripts/guardrails/deps.mjs`, `BUILD_TOOL`). Its major takes effect at
its merge, in CI and in the site's build: keep it in a pull request of
its own, so the week's other updates merge without that review.
What the check blocks (`minimumReleaseAge` or its exclusions,
`allowBuilds`, a lockfile the registry doesn't vouch for, a lifecycle
script) needs the maintainer's go: never work around it.
**Calls:** `release-widgets`, which prepares the release of the widgets
whose build changed when the maintainer asks for one: their approval of
the `publication` environment releases it.

**Read [untrusted input](../../../docs/operations/untrusted-input.md)
first.** A package's changelog and release notes say what its authors
claim; the catalog's own checks in a real Grist decide.

## Rules

- **Never bypass pnpm's age check** ([ADR 0006](../../../docs/decisions/0006-dependency-age.md)):
  no `minimumReleaseAgeExclude` entry. In this repository a version
  installs once it is 7 days old: a younger one waits for next week's run,
  a security fix included. Anything sooner is the maintainer's decision
  alone, never an exclude entry an agent adds.
- **A 0.x minor is a major** (0.3 to 0.4 may break): it gets its own pull
  request and its changelog read as a major's.
- **fumadocs moves as one** (the site's): `fumadocs-ui` is an `npm:` alias
  (`npm:@fumadocs/base-ui@<version>` in `apps/www/package.json`) that needs
  `fumadocs-core` at its own version. So `fumadocs-core`, `fumadocs-mdx` and
  `fumadocs-typescript` move only together with the alias, in a pull request
  of their own. Moving the alias is a block: the maintainer's go, then their
  approving review (#246). A routine update that moves fumadocs without the
  alias leaves that peer unmet: leave fumadocs out of it.
- **Nothing commits onto Dependabot's branch** (`docs/operations/releasing.md`):
  a foreign commit stops it rebasing, leaves its CI waiting, and gets past
  the changeset check, which lets Dependabot's own pull requests through.
- **Behind `main` or in conflict, it is replaced**
  ([ADR 0033](../../../docs/decisions/0033-dependabot-replaced.md)):
  `main` requires an up-to-date branch, and Dependabot rebases only on its
  own schedule. Open your own pull request from `main` with the same
  versions: an action pinned to the commit its tag names (`git ls-remote
  https://github.com/<owner>/<action> 'refs/tags/<tag>' 'refs/tags/<tag>^{}'`,
  the `^{}` line when there is one), a lockfile made again with `pnpm`
  under the age check (a version still too young waits, Dependabot's pull
  request left open), and a changeset for what ships, the template's
  included. Then close Dependabot's, with a link to yours.
- **No widget version is raised here.** An update reaches a widget when it
  is released; `release-widgets` prepares that when the maintainer asks
  for it, and their approval of `publication` releases it.

## Steps

1. **Read what moves:** the changelog of each package between the two
   versions, for breaking changes and security notes, and each licence
   against the allow list ([ADR 0015](../../../docs/decisions/0015-widget-licences.md)).
2. **Let CI run every widget:** a change to the lockfile runs the whole
   catalog (`scripts/ci/changes.mjs`): spec checks, typecheck, lint,
   tests, build, sizes, then each widget in a real Grist.
3. **Read the comparison with the last releases** in the `widgets` jobs'
   summaries. A routine update should leave every widget "unchanged" (the
   Gantt has a known floor of about 0.2 %, `TODO.md`). Anything else: open
   the `-diff.png`, and say in the pull request why the change is right,
   or don't merge it.
4. **A red widget:** fix it in a pull request of its own, merged first;
   Dependabot's pull request is then behind `main`, and replaced as
   above. When the update and the fix must land together, the
   replacement carries both, under the same authority rules.
5. **Merge it** under the merge authority above, with everything green and
   the evidence in the pull request: what moved, the comparison lines, any
   change on screen and why. With a warning, the review reads a head, and
   a push after it, a merge of `main` included, needs a verification
   review of that push (`independent-review.md`, steps 6 and 7).
   Then log the run in [the upkeep log](../../../docs/operations/upkeep-log.md),
   in a docs pull request of its own (an agent's merge: the docs row).
