# Testing

> Rules for writing tests, and for asking for them in review
> ([ADR 0032](../decisions/0032-tests-keep-bar.md)). Adapted from T3
> Code's testing rules (below).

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
     the guardrails themselves, or a budget (`AC-volume`, the size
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
  `it("AC-2, AC-5 …")` when one path proves several. `check-widgets` and
  the `tests` check read the names.
- **A criterion with no test says so** in its spec, after its text:
  `(no test: <why>; proof: <where>)`, for example
  `(no test: layout; proof: the real-Grist check's screenshots)`.
- **`AC-volume` keeps its test** ([ADR 0018](../decisions/0018-standard-criteria.md)).
  `AC-keyboard`, `AC-narrow` and `AC-readonly` are proved by the
  real-Grist check (`--standard`), with no test.

## Waiting for work

A test that needs a timeout to pass is wrong.
- **No sleeps and no polling loops.** Await the thing that marks the
  milestone: `findBy…`, `vi.waitFor`, a promise the code returns.
- **Fake timers for time.** `vi.useFakeTimers()` and `vi.advanceTimersByTime()`,
  never a real delay; no `Date.now()` or `performance.now()` deltas:
  assert on what happened, not how long it took.
- **No per-test timeout and no retry,** apart from `AC-volume`'s
  (`VOLUME_TIMEOUT_MS`). A flaky test is fixed, not retried.
- **No `.skip`, `.only` or `.todo` on `main`.** The `tests` check warns on
  a new one.

## In review

- **A reviewer asking for a test** names the realistic regression it
  would catch, and why the existing checks miss it. Never for exotic
  edges or cosmetic, focus or layout tweaks.
- **A new test that fails the rules above** is a nit, with its fix:
  delete it, fold it into an existing case or table, keep one layer, or
  move pure logic out of a component test into a unit test beside it.

## Source

Adapted from T3 Code's
[`docs/internals/15_testing.md`](https://github.com/pingdotgg/t3code/blob/main/docs/internals/15_testing.md),
Copyright (c) 2026 T3 Tools Inc., used under the
[MIT License](https://github.com/pingdotgg/t3code/blob/main/LICENSE).
