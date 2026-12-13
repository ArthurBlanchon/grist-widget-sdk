# 0032. Proof first; a test is kept only past the keep bar

- **Status:** accepted on its merge, on the maintainer's brief of
  2026-12-12 ("Suivons le retour d'experience de theo pour la tension a
  trancher")
- **Date:** 2026-12-12
- **Amends:** `widgets/AGENTS.md`'s "every criterion has a test", and the
  bar of the [plan to 0.8.0](../history/2026-11-15-plan-0.8.md) ("a test
  per criterion"), which [ADR 0023](./0023-template-is-the-only-start.md)
  repeats
- **Amended by:** [ADR 0034](./0034-the-solo-factory.md): the `tests`
  check is retired; `check-widgets` alone refuses a criterion with neither
  a test nor its proof, and a test removed makes a pull request sensitive

## Context

The repository holds about 1,100 tests: 353 in the SDK, 193 in the CLI,
314 in the catalog widgets, 244 in the scripts. Every catalog widget's
criterion (`**AC-n**` in its `SPEC.md`) had to be named by a test
(`it("AC-n …")`), and `check-widgets` and the `tests` check refused one
that wasn't. So each criterion got a test of its own, a layout or focus
one included, though jsdom can't see layout and the real-Grist check
(`e2e-grist --standard`, its screenshots, the comparison with the last
release) is what proves it.

T3 Code's testing rules (`docs/internals/15_testing.md`, MIT) come from
the same kind of factory, run by agents: proof is not a permanent test,
and a test is kept only when it catches a realistic regression nothing
else catches, where a regression would matter. The maintainer chose to
follow them, where they and the rule above pulled apart.

## Decision

1. **The rules are [testing.md](../operations/testing.md)**, adapted from
   T3 Code's for this repository: what to test (the keep bar, what to
   leave out, extend before adding, one layer), how a test waits, and
   what a review asks of tests.
2. **A widget's criteria stay its contract.** The spec lists every
   criterion, and the pull request that adds or changes one records its
   proof (a test, the real-Grist check's lines or screenshots, a
   reproduction). A criterion keeps a test when the test clears the keep
   bar, and one test may prove several (`it("AC-1, AC-3 …")`, or a
   table). A criterion with no test says so in its spec, with where its
   proof is: `(no test: <why>; proof: <where>)`. `check-widgets` and the
   `tests` check accept either, and still refuse a criterion with neither.
3. **`AC-volume` keeps its test** ([ADR 0018](./0018-standard-criteria.md)):
   it guards a budget, which the keep bar keeps.
4. **The tests already there are pruned as their own work,** on the
   maintainer's brief, one area per pull request. A test removed is still
   a `tests` warning, reviewed, and never removed to get a check green
   (`AGENTS.md`).
5. **A review asking for a test** names the regression it would catch and
   why the existing checks miss it. A new test that fails the keep bar is
   a nit, with its fix: delete it, fold it into an existing case or table,
   or keep one layer.

## Consequences

- A widget carries fewer tests, each one for a reason; its spec still
  lists every criterion, and says which ones its tests prove.
- A criterion with no test can regress between two releases with every
  unit test green. The real-Grist check on each pull request, and the
  comparison with the last release before each one, are what catch it:
  a criterion goes without a test only where they see it.
- Fewer tests means faster CI, and less to update with each change.
