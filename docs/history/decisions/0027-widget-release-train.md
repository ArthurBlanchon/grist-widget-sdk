# 0027. Catalog widgets ship by an approved train; `main` is `/dev/`

- **Status:** superseded by [0034](../../decisions/0034-the-solo-factory.md) (2026-12-13); before that, accepted, on the maintainer's go of 2026-12-05 on #192;
  amended by [ADR 0029](./0029-releases-on-demand.md): the npm packages
  and the catalog are released apart, each when the maintainer decides;
  amended by [ADR 0030](./0030-process-and-releases.md): what an agent
  merges is `AGENTS.md`'s table, breaking changes and access included;
  a widget's Content Security Policy, hosts included, stays the
  maintainer's (where it already allows any host, a new data flow in the
  code is the release review's to read);
  amended by [ADR 0031](./0031-publication.md), in force since the first
  publication (#223, 2026-12-12): its train is not built; releases ship by
  a publication the maintainer approves
- **Date:** 2026-12-05
- **Amends:**
  - [ADR 0012](./0012-merge-authority.md): a catalog widget's merge is no
    longer a release. Changing a widget's version, or a pending changeset,
    is the maintainer's (decision 6). What an agent merges on its own is
    otherwise unchanged.
  - [ADR 0013](../../decisions/0013-widget-channels.md): `/dev/` is where every change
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
entirely on their own. Three reviews of this record (#192) showed that this
can't be made safe on today's infrastructure:

- **One build.** Cloudflare Pages builds the site in one run, which builds
  every widget's `/dev/` from `main` and copies the released versions from
  `widgets-dist` in the same container. Build code merged without review
  could change a released copy, and the check of it, before publishing.
- **One origin.** `/dev/` and the released widgets share
  `gristwidgets.com`, and so the browser's storage, in the same Grist host.
  Code on `/dev/` can read what a released widget keeps there.
- **Any widget's code can send data out.** A Content Security Policy
  doesn't stop a frame from navigating itself, or from opening a window,
  to an address that carries the data. Four widgets' policies allow any
  origin outright as well: `connect-src grist` in Attachment viewer, File
  uploader and Signature pad, and `https:` for images, styles, fonts,
  frames and media in Document template.
- **One account.** Agents act through the maintainer's account, so GitHub
  can't tell an agent's approval of a deployment from the maintainer's.

This record therefore takes the train now (decisions 1 to 8), and leaves
the agents' autonomy for a later record once those are dealt with (Later,
below).

## Decision

**A catalog widget's change lands on `main`, which is its `/dev/`; it ships
only with the release train, which the maintainer reviews and approves.**

1. **Changes are described, not versioned.** A pull request that changes
   what a widget does adds a changeset for that widget
   (`@grist-widgets/<slug>`: patch, minor or major, and its changelog line
   for the people using it). It doesn't touch the widget's `version`. "If
   in doubt between a minor and a major, it is a major" still holds.
   `check-widgets` requires a pending major changeset whenever the widget's
   declaration, against its last release, loses, renames or retypes a
   column, or raises its access.
2. **One train, reviewed and approved.** The Version Packages pull request
   carries the npm packages and the widgets. For each widget it shows:
   - its new version and its `CHANGELOG.md` entry;
   - its declaration's differences from its last release (columns, access,
     options read) and its CSP's;
   - a link to the diff of everything its bundle is built from since that
     release (`widgets/<slug>/`, `widgets/_shared/`, the SDK, the
     lockfile), in the job's summary, since a pull request's body can't
     hold it.

   **Its merge is the maintainer's go,** given after reading it and trying
   each widget at `/widgets/<slug>/dev/`. The trial uses a document of
   throwaway data, never one with real data: `/dev/` runs unreleased code.
   It also uses a browser profile that has never opened a released widget,
   since `/dev/` shares their origin. The go names the pull request's head
   commit, and the merge is made with it (`sha`).

   **The release builds the commit that was approved, not `main`.** The
   repository squashes merges and doesn't require a pull request to be up
   to date. The merge commit can therefore hold changes merged on `main`
   after the review.
   - The release reads the merged pull request's head, the commit the go
     named, and builds every version from it.
   - It records that commit next to each version in `widgets-dist`.
   - Anything merged on `main` meanwhile stays on `/dev/`, with its
     changeset pending, for the next train.

   **It runs in a GitHub environment, `widgets`,** whose only reviewer is
   the maintainer, as `publish` runs in `npm`. It runs only on a Version
   Packages merge, and the maintainer checks that before approving.
   - A failed run is re-run: it builds the same recorded commit, never a
     later one.
   - A refused release is undone by reverting the train's merge on `main`
     (the maintainer's go). That puts its changesets back. Code that
     shouldn't ship on the next train is reverted with it.
3. **Changesets, configured for private, bundled widgets.** The widgets
   leave `.changeset/config.json`'s `ignore` list, which gains
   `privatePackages: { version: true, tag: false }` and keeps the other
   private packages out: `@grist-widgets/shared` and `www`. Each widget
   lists `grist-widget-sdk` and `@grist-widgets/shared` as development
   dependencies (they are bundled), so a release of the SDK raises no
   widget by itself.
4. **Builds that change without a changeset get one at train time.** A
   dependency, `_shared/` or SDK update changes widgets' builds with no
   changeset of theirs.
   - **The comparison.** In `release.yml`, before changesets/action, a
     read-only job with no secrets builds each widget whose declared
     version is in `widgets-dist`. It compares the build with the release
     of that same version (ADR 0026's comparison). A widget whose declared
     version isn't released yet (a train waiting for approval) is skipped.
     The job hands on only slugs, each checked against `^[a-z0-9-]+$` and
     the folders of `widgets/`.
   - **The changesets.** The version step then writes a patch changeset
     ("built with updated libraries") for each such widget that has none
     pending, and runs `changeset version`. Those changesets therefore land
     in the Version Packages pull request itself, where the maintainer
     reads them, never on `main`.
   - **What runs with the write token:** no widget build and none of the
     widgets' dependencies. Only the changesets tooling runs (its CLI, the
     formatter and a changelog function), as in today's `version-pr` job.
     A changelog function of our own lives in `scripts/` and uses Node's
     built-ins only.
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
     out of the site, its last release served instead. A widget with no
     release yet is left out of the site and the catalog until its first.
     A release waiting for approval, or refused, then stalls neither site.
   - `release-widgets` leaves the site deploy's chain. Once it has pushed
     to `widgets-dist`, it starts both deploys itself: GitHub Pages' by a
     `workflow_dispatch` (which `GITHUB_TOKEN` may start), and Cloudflare's
     by a deploy hook kept as a secret of the `widgets` environment. Its
     concurrency group is its own, never cancelled, so a routine run can't
     displace a release waiting for approval.
6. **Who merges what: ADR 0012's table, with the release moved.**
   - **What an agent merges on its own doesn't change.** That is a green
     pull request changing a catalog widget with a patch or minor changeset,
     on ADR 0012's terms (no column removed, renamed or retyped, no higher
     `access`, no new outbound host, options read as before), or
     `widgets/_shared/` without breaking a widget. Those terms are read
     against the pull request's base, so a second breaking change is caught
     even while a major is already pending.
   - **A major changeset, a raised access, a new outbound host or a changed
     Content Security Policy** keeps the maintainer's go, as today.
   - **The maintainer's go also covers:**
     - any pull request that changes a widget's `version` line, whichever
       way, which `check-widgets` refuses outside the Version Packages pull
       request;
     - any pull request that removes, moves or lowers a pending changeset
       it didn't add.
   - **The rest of the table is unchanged.**
   - What changes is what an agent's merge means: it reaches `/dev/`, not
     the people using the widget. "A catalog widget's merge is a release"
     leaves `AGENTS.md`.
7. **A security fix runs the train at once.** `changeset version` takes
   every pending changeset, so a fix can't ship on its own terms:
   - the fix's pull request adds a patch changeset for each widget whose
     build it changes (a fix in the SDK, `_shared/` or a dependency), found
     by the comparison run on it;
   - the train runs as soon as the fix is merged, and the maintainer
     reviews all that is pending with it;
   - a widget changeset that isn't ready can be set aside: moved out of
     `.changeset/` for that train, in the fix's pull request, and put back
     after it. The widget then isn't versioned or rebuilt;
   - code that isn't ready in a package or widget that does ship is
     reverted from `main` first. For example, a widget's security fix
     can't ship while a major of the same widget is pending: the major
     would carry it to `/v<major+1>/`;
   - a security train skips decision 4's train-time changesets. The fix's
     own changesets stand in for them, and widgets set aside aren't
     rebuilt.
8. **An agent never approves a deployment.** Agents act through the
   maintainer's account, so GitHub can't tell an agent's approval from the
   maintainer's. The approval is therefore a rule agents keep. A hook in
   `.claude/settings.json` refuses the calls that would approve one, but
   it guards against accidents only: it doesn't see a request built in a
   variable, nor a browser acting with the maintainer's login, nor a
   session that doesn't load this repository's settings. A lock is for
   Later.

This applies once its implementation has merged (below). Decisions 1 to 5
land in one pull request: the widgets in changesets without the new release
job would raise each version twice, and publish without the `widgets`
environment. The hook (8) and the rules and skills that speak of versions
(6) follow. Until the first of these merges, ADR 0012's table and today's
release job hold as written.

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
   whatever the build executes:
   - `_shared/vite.ts`, `csp.mjs` and `plugin-api*`;
   - each widget's `vite.config.ts` and `package.json` scripts;
   - PostCSS and Tailwind configuration files, and `@plugin`/`@config` in
     a widget's CSS, which `check-widgets` would refuse.

Even then, a Content Security Policy doesn't stop a widget from navigating
its frame to an address that carries data. The train's diff stays the
review of what a widget can send out, and that record says how much of it
the maintainer reads.

## Consequences

- **Implementation, each on the maintainer's go,** in the order above:
  - one pull request for decisions 1 to 5:
    - `.changeset/config.json` (decision 3), and the widgets' changelogs
      in the catalog's `## x.y.z (date)` form;
    - the widgets' `package.json`: the SDK and `_shared` as development
      dependencies;
    - `check-widgets`: a widget's changed source needs a changeset, a
      breaking declaration needs a major, and a `version` changes only in
      the Version Packages pull request;
    - `release.yml`: the train-time comparison and changesets, and the
      per-widget summary; the `unreleased-widgets` workflow removed;
    - `deploy-apps.yml`, `scripts/widgets/release.mjs` and
      `build-site.mjs`: `release-widgets` in its own workflow and the
      `widgets` environment, built from the approved head with that commit
      recorded, `/dev/` built apart in Actions, released copies checked,
      unreleased versions left out, both deploys started after a release;
  - the hook in `.claude/settings.json` (decision 8);
  - `AGENTS.md`, `widgets/AGENTS.md`, `docs/operations/releasing.md` and
    the skills that version a widget (`new-widget`, `fix-issue`,
    `release-widgets`, `catalog-upgrade`);
  - the statuses of ADRs 0004, 0012, 0013 and 0026, and their rows in this
    folder's README: "amended by 0027";
  - the `widgets` environment and its Cloudflare deploy hook, in the
    repository's settings: the maintainer's.
- **Fewer, larger releases.** A widget ships with the train, weekly or on
  demand, with all its changes since the last one under one version.
- **The maintainer reviews twice, as today plus once per train:** a
  widget's major, access or host change in its pull request, and each
  train as a whole, with its changelogs, differences, diffs, comparisons
  and `/dev/`.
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
