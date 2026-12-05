# 0027. Catalog widgets ship by an approved train; `main` is `/dev/`

- **Status:** accepted
- **Date:** 2026-12-05
- **Amends:** [ADR 0012](./0012-merge-authority.md) (a catalog widget's merge
  is no longer a release; what an agent merges on its own),
  [ADR 0013](./0013-widget-channels.md) (`/dev/` is where every change waits
  for its release) and [ADR 0026](./0026-one-maintenance-model.md), decision
  2 (the "Unreleased widget changes" pull request gives way to changesets).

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
  The preview hosts and the CI's screenshots were out of the agents' reach,
  so the agents checked pixels by hand.
- **Every merge needed the agent to judge "patch, minor or major" for
  good**, and a major needed the maintainer's go even when nothing reached a
  person yet.

## Decision

**A catalog widget's change lands on `main`, which is its `/dev/`; it ships
only with the release train, which the maintainer approves.**

1. **Changes are described, not versioned.** A pull request that changes
   what a widget does adds a changeset for that widget
   (`@grist-widgets/<slug>`: patch, minor or major, and its changelog line
   for the people using it). It doesn't touch the widget's `version`. The
   widgets leave `.changeset/config.json`'s `ignore` list. Changesets then
   versions them as the private packages they are, with no npm tag.
2. **One train, approved.** The Version Packages pull request carries the
   npm packages and the widgets alike: each widget's new version and its
   `CHANGELOG.md` entry. Its merge releases. `release-widgets` runs in a
   GitHub environment, `widgets`, whose only reviewer is the maintainer, as
   `publish` runs in `npm`. A push that releases no widget leaves no run
   waiting for an approval. Before approving, the maintainer reads, for
   each widget, its changelog, the comparison with its last release, any
   access or outbound host it gains, and tries it at `/widgets/<slug>/dev/`
   in a document of their own.
3. **Released versions stay immutable, `/dev/` is the only moving
   preview.** `/widgets/<slug>/<version>/` is never rebuilt, and
   `/v<major>/` and `/latest/` move only when the train ships (ADR 0013
   unchanged). `/dev/` serves `main` as today, and is now where every
   change waits, sometimes for days, before a release.
4. **Builds that change without a changeset get one at train time.** A
   dependency, `_shared/` or SDK update changes widgets' builds with no
   changeset of theirs. The release train's routine step (today
   `routine-changeset.mjs`) adds a patch changeset for each widget whose
   build differs from its last release (ADR 0026's comparison) and that has
   none pending. The "Unreleased widget changes" pull request and its daily
   workflow retire.
5. **Agents work on `/dev/` on their own.** In ADR 0012's table, a green
   pull request that changes a catalog widget (`widgets/<slug>/`), a major,
   a raised access or a new outbound host included, or `widgets/_shared/`,
   is merged by the agent, provided it carries its changeset, its spec and
   its tests. The maintainer's go moves to where a change reaches people:
   the train. These keep the go as before:
   - what CI, a release or a deploy runs (`.github/`, `scripts/`,
     `pnpm-workspace.yaml`, the lockfile beyond a bump), and a new
     dependency or a major bump: they run with the repository's rights
     before any review of a release;
   - `packages/core/`, `packages/create-grist-widget/` and the template, for
     now: their npm release is already approved, so a later record can
     extend this decision to them;
   - a security fix, an advisory, `SECURITY.md`;
   - the agents' rules (`AGENTS.md`, `.claude/`, `docs/decisions/`);
   - the Version Packages pull request, and the approval of its runs.
6. **An agent never approves a deployment.** Agents act through the
   maintainer's account, so GitHub can't tell an agent's approval from the
   maintainer's: until the agents have an identity of their own (a GitHub
   App or a machine account, `TODO.md`), the `widgets` and `npm`
   environments' approval is a rule agents keep, not a lock. With that
   identity, the environments list only the maintainer, and the rule
   becomes a lock.

This applies once its implementation has merged (below). Until then ADR
0012's table holds as written.

## Consequences

- **Implementation, each on the maintainer's go:**
  - `.changeset/config.json`: the widgets leave `ignore`, and their
    changelog keeps the catalog's `## x.y.z (date)` form (a changelog
    function of our own, or `check-widgets` reading changesets' form);
  - `deploy-apps.yml`: `release-widgets` in the `widgets` environment, run
    only when the push released a widget;
  - `check-widgets`: a widget's changed source needs a changeset, and a
    raised `version` outside the Version Packages pull request fails;
  - `routine-changeset.mjs`: the widgets' patch changesets (decision 4); the
    `unreleased-widgets` workflow removed;
  - `AGENTS.md`, `widgets/AGENTS.md`, `docs/operations/releasing.md` and the
    skills that version a widget (`new-widget`, `fix-issue`,
    `release-widgets`, `catalog-upgrade`) say the new way;
  - the `widgets` environment itself, in the repository's settings: the
    maintainer's.
- **Fewer, larger releases.** A widget ships with the train, weekly or on
  demand, with all its changes since the last one under one version. A
  security fix still ships at once: a train of its own, approved.
- **The maintainer's review moves from each pull request to each release.**
  It reads less code and more outcome: changelogs, comparisons and `/dev/`.
- **`/dev/` must never be installed.** Its page outside Grist already says
  so. A badge inside the widget when it is served from `/dev/` would make
  it plainer (an SDK change, its own go).
- **More autonomy means a bad change can sit on `main` until a train
  catches it.** CI still blocks red pull requests, `/dev/` shows the rest,
  and nothing reaches a document before the maintainer approves.
