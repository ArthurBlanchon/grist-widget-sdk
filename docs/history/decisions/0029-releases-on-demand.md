# 0029. Releases on the maintainer's decision; models through their subscription only

- **Status:** superseded by [0034](../../decisions/0034-the-solo-factory.md) (2026-12-13); before that, accepted, on the maintainer's go of 2026-12-06 on #200;
  amended on the maintainer's go of 2026-12-06 on #201: the release
  review (decision 3) applies from then, ahead of step 3
  (`independent-review.md`); amended by #204, which the maintainer merged
  on 2026-12-07: a widget's demo document
  travels only with its release, so a change to what it shows waits for
  that widget's next release, a change to the demo page's contract for
  every widget's, and a demo's takedown for a release or the maintainer's
  push (`site-deploy.md`); and by
  [ADR 0030](./0030-process-and-releases.md): npm-facing code is delivery
  now, not from step 4 (decision 4), and the release review also reads
  `.github/` and `scripts/` (decision 3);
  amended by [ADR 0031](./0031-publication.md), in force since the first
  publication (#223, 2026-12-12): the site joins the releases, in the same
  publication as the catalog widgets
- **Date:** 2026-12-06
- **Amends:**
  - [ADR 0028](./0028-continuous-delivery.md):
    - no release ships on its own: decision 5 (the waits) and decision
      6's cut and hold give way to the maintainer's release, whenever they
      want it. The rest of decision 6 stands (decision 1 below);
    - the review stays a session's, not a check: decision 4 is withdrawn,
      and decision 1 stands without the `review` check;
    - decision 7's short path gives way to decision 6 below, and a revert
      (decision 8) is a release like any other;
    - its steps become the five below.

    Decisions 2, 3, 9 and 10 stand. Where decision 3 says "until step
    6", the Version Packages pull request's approval is for good (the
    environments keep their reviewer); where it leaves weaker tests to the
    review (decision 4), they wait for the release review (decision 3
    below). Decision 9's isolation takes in `/template-preview/` too.
  - [ADR 0027](./0027-widget-release-train.md): the npm packages and the
    catalog widgets are released apart, not in one train.
  - [ADR 0004](./0004-release-train.md): no weekly cadence. A release is
    cut when the maintainer wants one, any day, from `main` as before.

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
them. Once a release is reviewed as a whole, the go can leave each change
into `main` and stay on the release, which ships everything at once.

Until then, `main` is not yet "nothing ships from here": a catalog
widget's release is its version raised on `main`, built with `main`'s SDK
and `_shared` code (ADR 0012), and `/dev/` shares the released widgets'
origin (ADR 0027, Context). The steps below keep the go on npm-facing code
until both have changed.

## Decision

1. **Every release is the maintainer's decision, at any moment.**
   - `main` is always ready to release. Its release pull requests are kept
     up to date on every push, with their checks run on them.
   - **To release, the maintainer approves** the release pull request's
     head commit and the release's environment (`npm` or `widgets`). Both
     environments keep the maintainer as their reviewer, for good.
   - **The npm packages and the catalog widgets are released apart.** One
     can ship without the other: approving one releases nothing of the
     other. How (two pull requests, or one per environment) is step 3's
     choice.
   - **Nothing ships on its own.** There is no cut, no wait, no hold, and
     no schedule that releases. A scheduled run may prepare a release,
     never ship one.
   - **No wait between the decision and the release** beyond the
     dependencies' age (ADR 0006): the maintainer's decision is the
     human window that ADR 0028's waits stood in for.
   - **What ships is what was checked** (ADR 0028, decision 6, kept). A
     release pull request:
     - is reproducible from its commit: the release job's own run on it
       gives its head, whoever pushed to its branch;
     - is checked on the artifact built from its head;
     - ships exactly that artifact, matched by run ID and digest, from a
       run whose commit the API shows merges such a pull request.
2. **Models run only in Claude Code sessions, through the maintainer's
   subscription.**
   - No model's API key is stored in this repository's settings, its
     environments or its secrets. No workflow runs a model, whatever its
     credential.
   - The independent review stays a session's
     ([independent-review.md](../../operations/independent-review.md)): a
     fresh session, with that page's prompt, posts its verdict on the
     pull request. It is advice to the maintainer, never a check: anything
     an agent posts, an agent could have written.
3. **Before a release, everything it ships is reviewed.** When the
   maintainer asks for a release, a session that wrote none of it reviews
   the difference between the last release and what ships:
   - **for npm:** `packages/`, the template, and the dependencies they
     publish with;
   - **for a catalog widget:** everything its build takes in: its own
     directory, `widgets/_shared/`, `packages/core`, `pnpm-lock.yaml` and
     `pnpm-workspace.yaml`'s catalog.

   Its verdict is posted on the release pull request, and the maintainer
   reads it before approving. A release the maintainer approves without
   it goes out on their own judgement.
4. **Who merges into `main`.** `AGENTS.md`'s "Who merges what" decides,
   and only it: neither a check's result nor a reading of the setup's
   state is merge authority. This record says what it becomes:
   - **at step 2**, once the maintainer's setup is in place:
     - a guardrail needs the maintainer's approving review of its head
       commit in GitHub, after a session's independent review, instead of
       a go;
     - a catalog widget's release (its version raised on `main`) is a
       guardrail, as the `guardrails` check already holds. Its review
       covers what its build takes in (3), not only its diff;
     - npm-facing code (`packages/*/src/`, the template's `src/`) is a
       guardrail until step 4: the `guardrails` check holds it for the
       maintainer's approving review;
     - the rest of delivery (ADR 0028, decision 3) merges as ADR 0012 has
       it today. A widget's
       breaking change, raised access, new outbound host or security fix
       is held at its release by the guardrail above; before that, it
       rests on the agents' rules;
   - **at step 4**, once the release review (step 3) and the isolation
     have landed: npm-facing code is delivery again, and merges with no
     go, since it then reaches no one before a release: `/dev/` and
     `/template-preview/`, which run `main`'s code, are on an origin of
     their own.
5. **A release that goes wrong** (ADR 0028, decision 8): the live checks
   run after each release, and a confirmed failure opens the revert
   release's pull request at once, and an issue. The maintainer releases
   the revert as they release anything else.
6. **A security fix** is prepared at once, with its release pull request
   ready, and the maintainer is told. It ships when they release it, from
   `main` (ADR 0004). Shipping it without the rest of `main` (reverting
   what isn't ready, or another way) is step 3's to settle; until then,
   it ships with what `main` holds. An undisclosed vulnerability in this
   repository's code is fixed in the advisory's private fork
   (`SECURITY.md`), never in a public pull request.

**The steps.** Each lands only once the one before it has:

| Step | What lands | What it replaces |
| --- | --- | --- |
| 1 | Credentials apart from merged code (ADR 0028, decision 2) | Done |
| 2 | The identities, the rulesets, the `guardrails` and `tests` checks (ADR 0028, decisions 1 and 3) | The go on a guardrail and on npm-facing code: the maintainer's approving review in GitHub |
| 3 | ADR 0027's train, npm and the catalog released apart, checked as built and shipped as checked (1), with the release review (3) | The approval on each widget release: a widget merge stops being its release |
| 4 | The isolation of `/dev/` and `/template-preview/` (ADR 0028, decision 9) | The approval on each npm-facing change: it merges as delivery |
| 5 | The live checks after a release, the revert's pull request, the digest (ADR 0028, decisions 8 and 10) | Nothing: it tells the maintainer sooner |

Until step 2's setup is in place, ADR 0012 holds as written, except that
every release is the maintainer's from this record's acceptance: a catalog
widget's raised version needs their go (`AGENTS.md`), and a scheduled run
(`upkeep.md`, the `release-widgets` skill) prepares a release and tells
them, never merges it.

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
- **npm-facing code as delivery from step 2:** until step 3, a widget's
  release bundles `main`'s SDK under an approval of the widget's diff
  alone, and until step 4, `/dev/` runs it on the released widgets'
  origin.

## Consequences

- **The maintainer types no go,** once step 2's setup is in place. They
  approve, in GitHub:
  - a guardrail pull request, and, until step 4, npm-facing code (and,
    until step 3, each widget release);
  - from step 4, only guardrails and releases, each release after reading
    its review.
- **Nothing ships unread,** once step 3 lands: every release passes the
  maintainer, with everything it ships since the last release reviewed.
  ADR 0028's "What ships unread" no longer applies. The price: nothing
  ships while they are away, a security fix included.
- **`main` may hold changes no one has read** until the next release
  review: widget source, `_shared` code and dependency updates from step
  2, npm-facing code from step 4. They reach `/dev/`,
  `/template-preview/` and the site's build, which hold no credential
  (ADR 0028, decision 2) and, after step 4, can't reach the released
  widgets' storage. A release review that
  finds a problem in them is fixed or reverted on `main` before the
  release.
- **What no one reads before the release review:**
  - a test made weaker but not fewer, which the `tests` check misses;
  - an outside contribution re-pushed by an agent as its own work, which
    the `guardrails` check reads as the agents' (it reads the pull
    request's author, not where its commits came from).

  ADR 0028 left both to the automated review. They now wait for the
  release review, and the maintainer accepts that by accepting this
  record.
- **The review's integrity rests on the agents' rules:** a session misled
  by a pull request's text could post a wrong verdict. The maintainer's
  reading of the release, and the checks GitHub enforces, are what hold.
- **Reviews use the subscription's quota.** A release review reads more
  than one pull request's change. A review cut short by a usage limit is
  resumed, never skipped.
- **Records to update:**
  - with this record: the statuses of ADRs 0004, 0027 and 0028, and their
    rows in the README; `AGENTS.md`'s widget rows, `upkeep.md` and the
    `release-widgets` skill (every release is the maintainer's);
  - at step 2: `AGENTS.md`'s "Who merges what" (decision 4);
  - at step 3: `releasing.md`, `independent-review.md` (the release
    review), the skills `release-train` and `release-widgets`, and
    `upkeep.md` (the monthly widget release becomes a prepared release
    pull request, and a notice to the maintainer);
  - at step 4: `AGENTS.md` again, and the classifier's npm-facing rule
    (decision 4).
