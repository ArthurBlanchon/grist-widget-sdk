# 0029. Releases on the maintainer's decision; models through their subscription only

- **Status:** proposed
- **Date:** 2026-12-06
- **Amends:**
  - [ADR 0028](./0028-continuous-delivery.md):
    - no release ships on its own: decisions 5 and 6 (the waits, the cut,
      the hold) give way to the maintainer's release, whenever they want
      it;
    - the review stays a session's, not a check: decision 4 is withdrawn;
    - its steps become the five below.

    Decisions 1, 2, 3, 9 and 10 stand, and so does 8, except that a
    revert is a release like any other.
  - [ADR 0027](./0027-widget-release-train.md): the npm packages and the
    catalog widgets can be released apart.
  - [ADR 0004](./0004-release-train.md): no weekly cadence. A release is
    cut when the maintainer wants one, any day.

## Context

On 2026-12-06 the maintainer set two rules for the factory:

- **No automatic train.** They want to keep developing continuously, and
  to push, at any moment they choose, a new version of the SDK or the CLI
  to npm, or a new version of a widget to production. ADR 0028 had
  releases ship on their own, 24 or 72 hours after their changes merged,
  unless they set a hold.
- **No model through an API.** Models run only through their Claude
  subscription, in Claude Code sessions. ADR 0028's decision 4 needed a
  model's API key in GitHub Actions, for a review reported as a required
  check.

Without a model in CI, nothing GitHub enforces can read a change's
meaning. The checks of ADR 0028's step 2 (`gate`, `guardrails`, `tests`)
still hold what a check can hold: paths, authors, dependencies, tests,
credentials. Reading the code stays a person's, helped by a session's
review.

Releases on demand put that person where it matters: every release waits
for the maintainer, so nothing reaches npm or a widget's users without
them. That is where the go can go: not on each change into `main`, which
ships nothing, but on the release, which ships everything at once.

## Decision

1. **Every release is the maintainer's decision, at any moment.**
   - `main` is always ready to release. Its release pull requests are kept
     up to date on every push, with their checks run on them: the npm
     packages' Version Packages pull request, and the catalog's (ADR
     0027).
   - **To release, the maintainer approves** the release pull request's
     head commit and the release's environment (`npm` or `widgets`). Both
     environments keep the maintainer as their reviewer, for good.
   - **The npm packages and the catalog widgets are released apart.** One
     can ship without the other. How (two pull requests, or two
     environments approved separately) is ADR 0027's implementation's
     choice (step 3 below), as long as approving one releases nothing of
     the other.
   - **Nothing ships on its own.** There is no cut, no wait, no hold, and
     no schedule that releases. A scheduled run may prepare a release,
     never ship one.
   - **No wait between the decision and the release** beyond the
     dependencies' age (ADR 0006): the maintainer's decision is the
     human window that ADR 0028's waits stood in for.
2. **Models run only in Claude Code sessions, through the maintainer's
   subscription.**
   - No model's API key is stored in this repository's settings, its
     environments or its secrets. No workflow runs a model, whatever its
     credential.
   - The independent review stays a session's
     ([independent-review.md](../operations/independent-review.md)): a
     fresh session, with that page's prompt, posts its verdict on the
     pull request. It is advice to the maintainer, never a check: anything
     an agent posts, an agent could have written.
3. **Before a release, its whole change is reviewed.** When the
   maintainer asks for a release, a session that wrote none of it reviews
   the difference between the last release and the release pull
   request's head: for npm, `packages/` and the template; for the
   catalog, each widget released. Its verdict is posted on the release
   pull request, and the maintainer reads it before approving. A release
   the maintainer starts without asking an agent goes out without it, on
   their own judgement.
4. **Changes into `main` follow ADR 0028's decision 3.** Once step 2's
   setup is in place:
   - **a delivery pull request merges with no go,** npm-facing code
     included (the SDK, the CLI outside its security modules, the
     template), since it reaches no one before a release (1);
   - **a guardrail needs the maintainer's approving review** of its head
     commit in GitHub, after a session's independent review, as today;
   - **until step 3** (ADR 0027's train), a catalog widget's merge is
     still its release. ADR 0012's widget rows (a breaking change, a
     raised access, a new outbound host, a security fix) keep needing the
     maintainer's approval until then.
5. **A release that goes wrong** (ADR 0028, decision 8): the live checks
   run after each release, and a confirmed failure opens the revert
   release's pull request at once, and an issue. The maintainer releases
   the revert as they release anything else.
6. **A security fix** is prepared at once and the maintainer is told,
   with its release pull request ready: from the last release's commit
   with the fix on top when the rest of `main` isn't to ship with it.
   It ships when they release it. An undisclosed vulnerability in this
   repository's code is fixed in the advisory's private fork
   (`SECURITY.md`), never in a public pull request.

**The steps.** Each lands only once the one before it has:

| Step | What lands | What it replaces |
| --- | --- | --- |
| 1 | Credentials apart from merged code (ADR 0028, decision 2) | Done |
| 2 | The identities, the rulesets, the `guardrails` and `tests` checks (ADR 0028, decisions 1 and 3) | The go: a guardrail by the maintainer's approval in GitHub, delivery (npm-facing code included) with none |
| 3 | ADR 0027's train, with the npm packages and the catalog released apart, and the release review (3) | The go on each widget change: a widget merge stops being its release |
| 4 | The isolation of `/dev/` (ADR 0028, decision 9) | Nothing: it bounds what an unreleased change can reach |
| 5 | The live checks after a release, the revert's pull request, the digest (ADR 0028, decisions 8 and 10) | Nothing: it tells the maintainer sooner |

Until step 2's setup is in place, ADR 0012 holds as written.

## What stays with the maintainer

- **Every release,** npm and widgets, reverts and security fixes
  included.
- **The guardrails** (ADR 0028, decision 3, and "What stays with the
  maintainer").
- **Outside contributions:** with no review check, a fork's pull request
  is a guardrail, approved by the maintainer.
- **What needs their accounts,** as in ADR 0028. There is no hold
  variable and no model's key to set up.

## Options not taken

- **A model in GitHub Actions** with an API key (ADR 0028's decision 4),
  or with a token made from the subscription for a workflow: either puts
  a model in CI, which the maintainer ruled out. The review could then
  have been a required check that no agent's post can imitate.
- **Automatic releases with a hold** (ADR 0028, decision 6): they would
  ship while the maintainer isn't looking, which is what they don't want.

## Consequences

- **The maintainer types no go for a change into `main`** once step 2's
  setup is in place. They approve, in GitHub:
  - a guardrail pull request, when one comes;
  - a release, when they want one, after reading its review.
- **Nothing ships unread.** ADR 0028's "What ships unread" no longer
  applies: every release passes the maintainer, with the whole change
  since the last release reviewed. The price: nothing ships while they
  are away, a security fix included.
- **`main` may hold changes no one has read** until the next release
  review. They reach `/dev/` and the site's build, which hold no
  credential (ADR 0028, decision 2) and, after step 4, can't reach the
  released widgets' storage. A release review that finds a problem in
  them is fixed or reverted on `main` before the release.
- **The review's integrity rests on the agents' rules:** a session misled
  by a pull request's text could post a wrong verdict. The maintainer's
  reading of the release, and the checks GitHub enforces, are what hold.
- **Reviews use the subscription's quota.** A release review reads more
  than one pull request's change. A review cut short by a usage limit is
  resumed, never skipped.
- **Records to update as the steps land:**
  - 0027's status, at step 3 (0028's and 0004's change with this
    record);
  - `AGENTS.md`'s "Who merges what", at step 2: delivery by the agent,
    guardrails and releases by the maintainer's approval;
  - `releasing.md`, `independent-review.md` (the release review), and the
    skills `release-train` and `release-widgets`, at step 3;
  - `upkeep.md`: the monthly widget release becomes a prepared release
    pull request, and a notice to the maintainer.
