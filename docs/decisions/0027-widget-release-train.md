# 0027. Catalog widgets ship by an approved train; `main` is `/dev/`

- **Status:** proposed
- **Date:** 2026-12-05
- **Amends:**
  - [ADR 0012](./0012-merge-authority.md): a catalog widget's merge is no
    longer a release, and raising a widget's version is the Version
    Packages row (decision 6). What an agent merges on its own is
    otherwise unchanged.
  - [ADR 0013](./0013-widget-channels.md): `/dev/` is where every change
    waits for its release.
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
- **Little look before release.** A pull request's Cloudflare preview
  serves its branch at `/widgets/<slug>/dev/` (ADR 0013), but `/dev/` on the
  site serves `main`, which was already released: there was no stage where
  a set of changes was tried together before reaching people.
- **Every merge needed the agent to judge "patch, minor or major" for
  good.**

ADR 0026 set changesets for the widgets aside: every SDK pull request would
carry up to sixteen entries, and changesets would raise every widget that
depends on the SDK. Decision 3 below meets both: the SDK becomes a
development dependency of each widget, which changesets doesn't raise
dependents for, and a build changed without a changeset of its own gets one
at train time from ADR 0026's own comparison, not from each SDK pull
request. External widgets keep ADR 0026's way unchanged.

The maintainer also asked whether agents could then develop on `/dev/`
entirely on their own. Two reviews of this record (#192) showed that this
can't be made safe on today's infrastructure:

- **One build.** Cloudflare Pages builds the site in one run, which builds
  every widget's `/dev/` from `main` and copies the released versions from
  `widgets-dist` in the same container. Build code merged without review
  could change a released copy, and the check of it, before publishing.
- **One origin.** `/dev/` and the released widgets share
  `gristwidgets.com`, and so the browser's storage, in the same Grist host.
  Code on `/dev/` can read what a released widget keeps there.
- **Open policies.** Four widgets' policies already allow any outbound
  origin (`connect-src grist` in Attachment viewer, File uploader and
  Signature pad; `img-src https:` in Document template): a code change
  alone can send data out.
- **One account.** Agents act through the maintainer's account, so GitHub
  can't tell an agent's approval of a deployment from the maintainer's.

This record therefore takes the train now (decisions 1 to 8), and leaves
the agents' autonomy for a later record once those four are dealt with
(Later, below).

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
   carries the npm packages and the widgets. For each widget it shows its
   new version and its `CHANGELOG.md` entry, its access and CSP
   differences from its last release, and, for a widget whose policy allows
   any outbound origin, its source diff since that release.
   - **Its merge is the maintainer's go,** given after reading it and
     trying each widget at `/widgets/<slug>/dev/`. The trial uses a
     document of throwaway data, never one with real data: `/dev/` runs
     unreleased code. It also uses a browser profile that has never opened
     a released widget, since `/dev/` shares their origin. The go names the
     pull request's head commit, and the merge is made with it (`sha`), so
     a later rewrite by changesets/action can't slip in.
   - **The release then runs in a GitHub environment, `widgets`,** whose
     only reviewer is the maintainer, as `publish` runs in `npm`. It runs
     only when the run's own commit is that merge, and the maintainer
     checks so before approving.
   - **Each version is built from the commit that set it.** That commit is
     the one that wrote its `version` line, checked out apart, never the
     run's latest `main`. A widget change merged after the train can then
     never enter a version already approved.
3. **Changesets, configured for private, bundled widgets.** The widgets
   leave `.changeset/config.json`'s `ignore` list, which gains
   `privatePackages: { version: true, tag: false }`. Each widget lists
   `grist-widget-sdk` and `@grist-widgets/shared` as development
   dependencies (they are bundled), so a release of the SDK raises no
   widget by itself. `_shared` stays ignored.
4. **Builds that change without a changeset get one at train time.** A
   dependency, `_shared/` or SDK update changes widgets' builds with no
   changeset of theirs.
   - **The comparison.** In `release.yml`, before changesets/action, a
     read-only job with no secrets builds the widgets and compares each
     with its last release (ADR 0026's comparison). It hands on only slugs,
     each checked against `^[a-z0-9-]+$` and the folders of `widgets/`.
   - **The changesets.** The version step then writes a patch changeset
     ("built with updated libraries") for each such widget that has none
     pending, then runs `changeset version`. It runs no package code. Those
     changesets therefore land in the Version Packages pull request itself,
     where the maintainer reads them, never on `main`.
   - The "Unreleased widget changes" pull request and its daily workflow
     retire.
5. **Released versions stay immutable, `/dev/` is the only moving
   preview.**
   - `/widgets/<slug>/<version>/` is never rebuilt, and `/v<major>/` and
     `/latest/` move only when the train ships (ADR 0013).
   - `/dev/` serves `main`. In GitHub Actions it is built in a job of its
     own, whose output can't reach the released folders.
   - Each deploy checks the released copies it serves against
     `widgets-dist` before publishing. On Cloudflare that check runs in the
     same build as `main`'s code, so it catches a mistake, not a build
     meant to defeat it. That is no weaker than today, where the same build
     runs the same code, and the agents' merge rights stay those of today
     (decision 6). Separating the two is for Later.
   - On `main`, a version declared but not yet in `widgets-dist` is left
     out of the site, and its last release is served instead. A release
     waiting for approval, or refused, then stalls neither site.
   - `release-widgets` leaves the site deploy's chain, and a push to
     `widgets-dist` rebuilds both origins.
6. **Who merges what: ADR 0012's table, with the release moved.**
   - **What an agent merges on its own doesn't change.** That is a green
     pull request changing a catalog widget with a patch or minor changeset,
     on ADR 0012's terms (no column removed, renamed or retyped, no higher
     `access`, no new outbound host, options read as before), or
     `widgets/_shared/` without breaking a widget.
   - **A major changeset, a raised access, a new outbound host or a changed
     Content Security Policy** keeps the maintainer's go, as today.
   - **Any pull request that raises a widget's `version` is the Version
     Packages row:** the maintainer's go, whatever `check-widgets` says of
     it.
   - **The rest of the table is unchanged.**
   - What changes is what an agent's merge means: it reaches `/dev/`, not
     the people using the widget. "A catalog widget's merge is a release"
     leaves `AGENTS.md`.
7. **A security fix runs the train at once.** `changeset version` takes
   every pending changeset, so a fix can't ship on its own terms:
   - the train runs as soon as the fix is merged, and the maintainer
     reviews all that is pending with it;
   - a widget changeset that isn't ready can be set aside: moved out of
     `.changeset/` for that train, in the fix's pull request, and put back
     after it. The widget then isn't versioned or rebuilt;
   - code that isn't ready in a package or widget that does ship is
     reverted from `main` first. For example, a widget's security fix
     can't ship while a major of the same widget is pending: the major
     would carry it to `/v<major+1>/`;
   - a security train skips decision 4's train-time changesets.
8. **An agent never approves a deployment.** Agents act through the
   maintainer's account, so GitHub can't tell an agent's approval from the
   maintainer's. The approval is therefore a rule agents keep. A hook in
   `.claude/settings.json` refuses the calls that would approve one, but
   it guards against accidents only: it doesn't see a request built in a
   variable, nor a browser acting with the maintainer's login, nor a
   session that doesn't load this repository's settings. A lock is for
   Later.

This applies once its implementation has merged (below), in this order:
the changesets' configuration and `check-widgets` (decisions 1, 3), then
the release workflow and the site build (2, 4, 5), the hook (8), and last
the rules and skills that speak of versions (6). Until then ADR 0012's
table holds as written.

## Later: agents on `/dev/` on their own

Letting an agent merge any change to a catalog widget or to
`widgets/_shared/` on its own (majors and raised access included), with
the train as the only review, takes a record of its own. That record comes
only once all four of these are in place:

1. **`/dev/` on an origin of its own** (a separate Cloudflare Pages
   project, or a subdomain), so that its code shares no storage with the
   released widgets. This also comes before any widget keeps a key in the
   person's browser (ADR 0010; M7's wave 3), whatever that later record
   decides.
2. **The released tree built apart from `main`'s code:** Cloudflare
   deployed from Actions with a checked, prebuilt artifact, or `/dev/` in
   its own project (1).
3. **A real lock on approvals:** the `widgets` and `npm` environments'
   only reviewer is a second GitHub account of the maintainer's, which no
   agent session ever holds (or an identity of the agents' own, then
   listed nowhere).
4. **The widgets' build configuration closed mechanically.** That means
   whatever the build executes: `_shared/vite.ts`, `csp.mjs`, `plugin-api*`,
   each widget's `vite.config.ts` and `package.json` scripts, and also
   PostCSS and Tailwind configuration files and `@plugin`/`@config` in a
   widget's CSS, which `check-widgets` would refuse.

Even then, a widget whose policy allows any outbound origin keeps a review
of its code: its source diff in the train, or the per-pull-request go.

## Consequences

- **Implementation, each on the maintainer's go,** in the order above:
  - `.changeset/config.json` (decision 3), and the widgets' changelogs in
    the catalog's `## x.y.z (date)` form (a changelog function of our own,
    or `check-widgets` reading changesets' form);
  - the widgets' `package.json`: the SDK and `_shared` as development
    dependencies;
  - `check-widgets`: a widget's changed source needs a changeset, and a
    breaking declaration needs a major (decision 1);
  - `release.yml`: the train-time comparison and changesets (decision 4),
    and the Version Packages pull request's per-widget summary
    (decision 2); the `unreleased-widgets` workflow removed;
  - `deploy-apps.yml`, `scripts/widgets/release.mjs` and `build-site.mjs`.
    `release-widgets` moves to its own workflow and the `widgets`
    environment, runs only on the train's merge and builds each version
    from the commit that set it. `/dev/` is built apart in Actions, the
    released copies are checked, unreleased versions are left out, and a
    push to `widgets-dist` triggers a rebuild (decisions 2 and 5);
  - the hook in `.claude/settings.json` (decision 8);
  - `AGENTS.md`, `widgets/AGENTS.md`, `docs/operations/releasing.md` and
    the skills that version a widget (`new-widget`, `fix-issue`,
    `release-widgets`, `catalog-upgrade`);
  - the `widgets` environment in the repository's settings: the
    maintainer's.
- **Fewer, larger releases.** A widget ships with the train, weekly or on
  demand, with all its changes since the last one under one version.
- **The maintainer reviews twice, as today plus once per train:** a
  widget's major, access or host change in its pull request, and each
  train as a whole, its changelogs, differences, comparisons and `/dev/`.
- **`/dev/` must never be installed, nor tried on real data.** Its page
  outside Grist already says so. A badge inside the widget when it is
  served from `/dev/` would make it plainer (an SDK change, its own go).
- **A bad change can sit on `main` until a train catches it.** CI still
  blocks red pull requests, `/dev/` shows the rest, and nothing reaches a
  document that installed the widget before the maintainer approves.
- **A security fix can be held up by what is pending.** Decision 7 sets
  changesets aside or reverts code; separate trains for the npm packages
  and the widgets would end that, at the cost of two configurations of
  changesets. Not taken now.
