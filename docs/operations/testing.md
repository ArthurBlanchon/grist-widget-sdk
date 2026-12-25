# Testing

> Rules for writing tests, and for asking for them in review
> ([ADR 0032](../decisions/0032-tests-keep-bar.md)).

## What to test

- **Proof is not a permanent test.** Every fix and every new criterion
  needs proof, recorded in its pull request: a reproduction that fails
  then passes, a temporary test, the real-Grist check's lines or
  screenshots, the comparison with the last release. Delete a temporary
  test before committing unless it clears the keep bar. Zero new tests is
  a valid outcome for a narrow fix.
- **The keep bar.** Commit a new test (or a row in a table) only when
  both are true:
  1. it catches a realistic regression that TypeScript, lint, the
     existing tests and the checks (`check-widgets`, the real-Grist check)
     miss;
  2. people using it would hit it and we would ship a fix for it, **or**
     it guards a high-consequence area: data written to a document,
     what data leaves a widget (links, HTML, outbound hosts), access and
     secrets, the Grist protocol the SDK speaks, a release or a deploy,
     the install's defences, or a budget (`AC-volume`, the size
     budgets).
- **Leave out:** what types already guarantee, trivial logic, a mock's
  calls mirrored back, callback wiring, props rendered to static markup,
  exotic edges with harmless outcomes, cosmetic, copy, ordering, focus or
  layout tweaks (jsdom has no layout: the real-Grist check and its
  screenshots are their proof), one-off typo or null guards, and
  `it.each` rows taking the same branch as a kept row.
- **Extend before you add.** When a test or a table covers the
  behaviour, add a row or an assertion there, not a new `it`. Almost never
  a new test file for a single fix. Test at one layer, the lowest one that
  fails on `main`: a fix in the SDK is tested in the SDK, not again in
  each widget that uses it.

## A widget's criteria

- **The spec lists every criterion** (`**AC-n**` in `SPEC.md`), and each
  one has a proof: a kept test, or the real-Grist check.
- **A test names the criteria it proves:** `it("AC-2 …")`, or
  `it("AC-2, AC-5 …")` when one path proves several. `check-widgets`
  reads the names.
- **A criterion with no test says so** in its spec, after its text:
  `(no test: <why>; proof: <where>)`, for example
  `(no test: layout; proof: the real-Grist check's screenshots)`.
- **`AC-volume` keeps its test** ([ADR 0018](../decisions/0018-standard-criteria.md)).
  `AC-keyboard`, `AC-narrow` and `AC-readonly` are proved by the
  real-Grist check (`--standard`), with no test.

## Pull requests and main

A pull request runs fast checks; `main` runs everything
([ADR 0034](../decisions/0034-the-solo-factory.md)).
`scripts/ci/changes.mjs` picks the jobs.

- **On a pull request,** the jobs its diff needs; `repo`, `workflows`,
  `supply-chain`, `dependency-review` and `changeset`; and the `widgets`
  matrix's static part (spec checks, typecheck, lint, tests, build, bundle
  size). A widget's own change runs it alone; a change to `_shared`, the
  SDK, the checks, the lockfile or CI runs them all.
- **On `main`,** every push runs every job, each commit in its own run:
  React 18, the packed SDK and CLI, the template's deploy and size budget,
  each widget in a real Grist, and `supply-chain` on what landed.

## Real Grist

The emulator is not Grist ([ADR 0002](../decisions/0002-real-grist-only.md)).

- **On `main`:** `ci.yml`'s `widgets` matrix (batches of 8), after its
  static checks: the real-Grist check on the pinned image with the
  standard criteria ([ADR 0018](../decisions/0018-standard-criteria.md)),
  axe, both themes, and each widget compared with its last release in its
  summary.
- **On a pull request:** the SDK's tests ask the emulator what a real
  Grist was asked (`packages/core/tests/recording/`). `differences.json`
  lists what differs, by reason: one more, or one gone but still listed,
  fails. A new case goes in `scripts/real-grist/record/document.mjs`, and
  `node scripts/real-grist/record.mjs` (Docker, Chromium) records again.
- **Each night:** `grist-nightly.yml` runs it with `--check` on Grist's
  latest release (`gristlabs/grist:stable`), and keeps one issue while the
  answers differ. What a widget or the SDK meets is fixed first; then the
  pin moves, with a new recording.
- **On demand:** `real-grist.yml` runs every catalog widget with the
  standard criteria and in Firefox, the template, the kit's page, and
  Grist's gallery serving the catalog's ids
  (`scripts/widgets/gallery-check.mjs`), on its
  `grist` input: `pinned` (default) or `stable`. An agent launches it in a
  batch that changes the SDK, the CLI or the catalog, before a release,
  and with `stable` once a Grist release is out:

```bash
gh api -X POST repos/ArthurBlanchon/grist-widget-sdk/actions/workflows/real-grist.yml/dispatches \
  -f ref=<branch> -f 'inputs[grist]=stable'
```

Whoever launched it reads it. The gallery step fails until a new widget or
major is published. A failure on the pinned image is a regression. On
`stable`: read the run's summary and screenshots, reproduce with
`pnpm e2e:grist widgets/<slug>` and `node scripts/real-grist/record.mjs
--check` under `GRIST_IMAGE=gristlabs/grist:stable`, and fix before the pin
(`packages/create-grist-widget/src/grist-local.mjs`) moves.

By hand, `pnpm e2e:grist widgets/<slug> --build` (`--keep` leaves Grist
running, with the document's URL) makes a document from the widget's
demo data, maps every column, and passes when the widget renders past
`GristBoundary` with no uncaught exception. A widget that
passes its tests and fails here found a case to record.

## Waiting for work

A test that needs a timeout to pass is wrong.
- **No sleeps and no polling loops.** Await the thing that marks the
  milestone: `findBy…`, `vi.waitFor`, a promise the code returns.
- **Fake timers for time.** `vi.useFakeTimers()` and `vi.advanceTimersByTime()`,
  never a real delay; no `Date.now()` or `performance.now()` deltas:
  assert on what happened, not how long it took.
- **No per-test timeout and no retry,** apart from `AC-volume`'s
  (`VOLUME_TIMEOUT_MS`). A flaky test is fixed, not retried.
- **No `.skip`, `.only` or `.todo` on `main`.** A skip added counts as a
  test removed: the pull request is sensitive (`AGENTS.md`).

## In review

A reviewer asking for a test names the regression it would catch and why
the checks miss it. A new test that fails the rules above is a nit, with
its fix: delete it, fold it into a case or a table, or keep one layer.

## Source

Adapted from T3 Code's
[`docs/internals/15_testing.md`](https://github.com/pingdotgg/t3code/blob/main/docs/internals/15_testing.md),
Copyright (c) 2026 T3 Tools Inc., used under the
[MIT License](https://github.com/pingdotgg/t3code/blob/main/LICENSE).
