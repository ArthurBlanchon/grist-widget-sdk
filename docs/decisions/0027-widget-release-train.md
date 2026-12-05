# 0027. Catalog widgets ship by an approved train; `main` is `/dev/`

- **Status:** proposed
- **Date:** 2026-12-05
- **Amends:**
  - [ADR 0012](./0012-merge-authority.md): a catalog widget's merge is no
    longer a release; what an agent merges on its own (decision 6).
  - [ADR 0013](./0013-widget-channels.md): `/dev/` is where every change
    waits for its release, and is built apart from the released folders.
  - [ADR 0004](./0004-release-train.md): the Version Packages pull request
    carries the widgets as well as the npm packages.
  - [ADR 0026](./0026-one-maintenance-model.md): decision 2's "Unreleased
    widget changes" pull request gives way to changesets, and its "Options
    not taken" are reversed for the catalog widgets (see Context).

## Context

Today a catalog widget's merge is its release (ADR 0012). A pull request
raises the widget's version, and the push to `main` publishes it at once and
for good: `deploy-apps.yml`'s `release-widgets` job builds each version
`widgets-dist` doesn't have, with no approval, and `/v<major>/` serves it to
every document that installed the widget. The npm packages work otherwise:
changesets collect the changes, the Version Packages pull request carries
the versions, and publishing waits for an approval in the `npm` environment
(ADR 0004).

The first weeks of December showed what the widgets' way costs:

- **Too many releases.** The Kanban board went from 0.4.0 to 0.15.0 in three
  days (#171 to #184): twelve versions published for good, each on `/v0/`
  the moment it merged. A change of habit (the arrow keys moving the focus,
  0.9.0) reached every document without a stage in between.
- **Versions chosen in each pull request.** Two branches raising the same
  widget collide (#162 and #190 both claimed Mermaid diagram 0.3.5), and each
  phase of a feature had to be merged before the next could take its
  version.
- **No look before release.** `/dev/` serves `main`, but `main` was already
  released: a change was never seen in a real document before it shipped.
- **Every merge needed the agent to judge "patch, minor or major" for
  good,** and a major needed the maintainer's go even when nothing reached a
  person yet.

ADR 0026 set changesets for the widgets aside: every SDK pull request would
carry up to sixteen entries, and changesets would raise every widget that
depends on the SDK. Decision 3 below meets both: the SDK becomes a
development dependency of each widget, which changesets doesn't raise
dependents for, and a build changed without a changeset of its own gets one
at train time from ADR 0026's own comparison, not from each SDK pull
request. External widgets keep ADR 0026's way unchanged.

## Decision

**A catalog widget's change lands on `main`, which is its `/dev/`; it ships
only with the release train, which the maintainer reviews and approves.**

1. **Changes are described, not versioned.** A pull request that changes
   what a widget does adds a changeset for that widget
   (`@grist-widgets/<slug>`: patch, minor or major, and its changelog line
   for the people using it). It doesn't touch the widget's `version`. "If
   in doubt between a minor and a major, it is a major" still holds, and
   `check-widgets` requires a major changeset when the widget's declaration,
   against its last release, loses, renames or retypes a column, or raises
   its access.
2. **One train, reviewed and approved.** The Version Packages pull request
   carries the npm packages and the widgets: each widget's new version and
   its `CHANGELOG.md` entry, and, for each widget, its access and CSP
   differences from its last release. **Its merge is the maintainer's go,
   given after reading it** and trying each widget at `/widgets/<slug>/dev/`
   in a document of throwaway data (never one with real data: `/dev/` runs
   unreleased code). The release itself then runs in a GitHub environment,
   `widgets`, whose only reviewer is the maintainer, as `publish` runs in
   `npm`. Before approving it, the maintainer checks that the waiting run's
   commit is that merge.
3. **Changesets, configured for private, bundled widgets.** The widgets
   leave `.changeset/config.json`'s `ignore` list, which gains
   `privatePackages: { version: true, tag: false }`. Each widget lists
   `grist-widget-sdk` and `@grist-widgets/shared` as development
   dependencies (they are bundled), so a release of the SDK raises no
   widget by itself. `_shared` stays ignored.
4. **Builds that change without a changeset get one at train time.** A
   dependency, `_shared/` or SDK update changes widgets' builds with no
   changeset of theirs. At train time a patch changeset ("built with
   updated libraries") is added for each widget whose build differs from
   its last release (ADR 0026's comparison) and that has none pending. That
   step keeps ADR 0026's isolation: the build runs in a read-only job with
   no secrets, which hands on only slugs, each checked against
   `^[a-z0-9-]+$` and the folders of `widgets/`; the job that writes the
   changesets runs no package code. The "Unreleased widget changes" pull
   request and its daily workflow retire.
5. **Released versions stay immutable, `/dev/` is the only moving
   preview.**
   - `/widgets/<slug>/<version>/` is never rebuilt, and `/v<major>/` and
     `/latest/` move only when the train ships (ADR 0013).
   - `/dev/` serves `main`. It is built in a job of its own, whose output
     can't touch the released folders, and each deploy checks the released
     copies it serves against `widgets-dist` before publishing.
   - On `main`, a version declared but not yet in `widgets-dist` is left
     out of the site, its last release served instead, so a release
     waiting for approval, or refused, stalls neither site.
   - `release-widgets` leaves the site deploy's chain. A push to
     `widgets-dist` rebuilds both origins.
6. **Agents work on `/dev/` on their own, within limits.** In ADR 0012's
   table, a green pull request that changes a catalog widget
   (`widgets/<slug>/`), a major or a raised access included, or
   `widgets/_shared/`, is merged by the agent, provided it carries its
   changeset, its spec and its tests. Grist asks the document's owner again
   before a widget gets a higher access. These keep the maintainer's go,
   after an independent review:
   - **a new outbound host, or any change to a widget's Content Security
     Policy** (ADR 0016 unchanged): on `/dev/`, such a change could send a
     document's data out with no prompt;
   - **the widgets' build configuration:** `widgets/_shared/vite.ts`,
     `csp.mjs`, `plugin-api*`, each widget's `vite.config.ts` and its
     `package.json` scripts. The site build runs them;
   - **every other row of ADR 0012**, unchanged: what CI, a release or a
     deploy runs, the packages and the template, a new or a major
     dependency, a security fix, the agents' rules, the Version Packages
     pull request.
7. **A security fix ships with the next train, at once.** `changeset
   version` takes every pending changeset, so a fix can't ship alone: the
   train runs as soon as the fix is merged, and the maintainer reviews all
   that is pending on `main` with it. Whatever isn't ready to ship is
   reverted from `main` first.
8. **An agent never approves a deployment.** Agents act through the
   maintainer's account, so GitHub can't tell an agent's approval from the
   maintainer's. Until the agents have an identity of their own (a GitHub
   App or a machine account, `TODO.md`), the approval is a rule agents keep,
   backed by a hook that refuses the agents' calls to approve a deployment.
   With that identity, the environments list only the maintainer, and the
   rule becomes a lock.

This applies once its implementation has merged (below). Until then ADR
0012's table holds as written.

## Consequences

- **Implementation, each on the maintainer's go:**
  - `.changeset/config.json` (decision 3), and the widgets' changelogs in
    the catalog's `## x.y.z (date)` form (a changelog function of our own,
    or `check-widgets` reading changesets' form);
  - the widgets' `package.json`: the SDK and `_shared` as development
    dependencies;
  - `deploy-apps.yml` and `build-site.mjs`: `release-widgets` in its own
    workflow and the `widgets` environment, `/dev/` built apart, released
    copies checked, unreleased versions left out, rebuilds on a push to
    `widgets-dist` (decision 5);
  - `check-widgets`: a widget's changed source needs a changeset; a raised
    `version` is allowed only in the commit that consumes the changesets,
    recognised by its content, not by its branch name; a breaking
    declaration needs a major (decision 1);
  - the train-time changesets (decision 4), and the `unreleased-widgets`
    workflow removed;
  - a hook in `.claude/settings.json` that refuses
    `gh api …/pending_deployments` (decision 8);
  - `AGENTS.md`, `widgets/AGENTS.md`, `docs/operations/releasing.md` and the
    skills that version a widget (`new-widget`, `fix-issue`,
    `release-widgets`, `catalog-upgrade`);
  - the `widgets` environment in the repository's settings, and the agents'
    own identity: the maintainer's.
- **Fewer, larger releases.** A widget ships with the train, weekly or on
  demand, with all its changes since the last one under one version.
- **The maintainer's review moves from each pull request to each train.**
  It reads less code and more outcome: changelogs, access and CSP
  differences, comparisons and `/dev/`.
- **`/dev/` must never be installed, nor tried on real data.** Its page
  outside Grist already says so. A badge inside the widget when it is
  served from `/dev/` would make it plainer (an SDK change, its own go).
- **A bad change can sit on `main` until a train catches it.** CI still
  blocks red pull requests, `/dev/` shows the rest, a change of host or
  build configuration still takes a go, and nothing reaches a document
  that installed the widget before the maintainer approves.
