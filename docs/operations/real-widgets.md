# Real widgets

> Read this before touching `real-widgets.yml`, `real-grist.yml` or
> `scripts/real-widgets/`, or when the real-widgets job turns red.

The emulator checks the SDK in isolation; these run it against widgets in
a real Grist ([ADR 0002](../decisions/0002-real-grist-only.md)).

## On every pull request

- **The reference widgets** (`ci.yml`'s `real-widgets` job, when
  `packages/core`, `packages/create-grist-widget` or these scripts change):
  each widget the awesome-grist-widgets registry marks `"reference": true`,
  plus `scripts/real-widgets/pending.json`, on its `dev` branch, with the
  pull request's packed builds: typecheck, test, build. A widget that
  fails is tried again on the versions its lockfile pins; only a failure
  those don't have is a regression, and turns `gate` red. Lint stays out.
- **The catalog widgets** (`ci.yml`'s `widgets` matrix, batches of 8 from
  `scripts/ci/changes.mjs`): a widget's own change runs it alone; a change
  to `_shared`, the SDK, the e2e harness, the lockfile or CI runs them
  all. Each runs its spec checks, typecheck, lint, tests, build, bundle
  size and the real-Grist check on the pinned image with the standard
  criteria ([ADR 0018](../decisions/0018-standard-criteria.md)): 320 px
  and 1,280 px with no horizontal overflow, the keyboard path with axe,
  and the document in view mode.

## Real Grist, on demand

`real-grist.yml` runs the reference widgets embedded in a real Grist,
every catalog widget with the standard criteria, Grist's gallery serving
the catalog's ids (`scripts/widgets/gallery-check.mjs`), every declared
type written and read back (`write-round-trip.mjs`), and references read
as row ids (`ref-read.mjs`). Its `grist` input is `pinned` (default) or
`latest`. Nothing runs it on a schedule: an agent launches it in a batch
that changes the SDK, the CLI or the catalog, before a release, and with
`latest` once a Grist release is out:

```bash
gh api -X POST repos/ArthurBlanchon/grist-widget-sdk/actions/workflows/real-grist.yml/dispatches \
  -f ref=<branch> -f 'inputs[grist]=latest'
```

Whoever launched it reads it. The gallery step fails for a widget or a
major not published yet, until the publication. A failure on the pinned
image is a regression. On `latest`: read the run's summary and
screenshots, reproduce with `docker pull gristlabs/grist:latest` then
`GRIST_IMAGE=gristlabs/grist:latest pnpm e2e:grist widgets/<slug>`, and
fix before the pin (`packages/create-grist-widget/src/grist-local.mjs`)
moves.

## By hand

```bash
pnpm e2e:grist ../world-map --build     # --keep leaves Grist running, with the document's URL
node scripts/real-widgets/check-widget.mjs ArthurBlanchon/world-map --sdk /tmp/grist-widget-sdk-<version>.tgz
```

`e2e:grist` (Docker, Playwright's Chromium) makes a document from the
widget's demo data, maps every column, and passes when the widget renders
past `GristBoundary` with no uncaught exception. A widget passing its
smoke test but failing here points at a gap in the emulator, fixed in the
SDK. The `"reference": true` mark is the maintainer's: the job runs those
widgets' code in this repository's CI.
