# 0028. Continuous delivery: approval by design, not by go

- **Status:** proposed
- **Date:** 2026-12-05
- **Amends:**
  - [ADR 0012](./0012-merge-authority.md): the maintainer's go in a session
    gives way to the controls below, row by row, as each lands.
  - [ADR 0027](./0027-widget-release-train.md): the train's approval
    becomes automatic gates (decisions 4 and 5), and its "Later" section
    is taken up here.
  - [ADR 0004](./0004-release-train.md): the npm packages ship
    continuously, through the same gates, instead of weekly.
  - [Independent review](../operations/independent-review.md): the review
    becomes a required check.

## Context

The maintainer wants the factory to run continuously, with no "go" typed
in a session for a change to merge or to ship.

Today the go makes up for four things the architecture doesn't do:

- **GitHub can't tell an agent from the maintainer.** Agents act through
  the maintainer's account, so no ruleset or environment can hold a change
  for the maintainer: whatever they can do, an agent can.
- **An agent could change its own guardrails.** CI, the release, the
  rules agents follow and the checks a change must pass all sit in the
  repository an agent writes to.
- **The review is read by a person.** ADR 0012 has an independent review
  before a go, and the maintainer reads it.
- **`/dev/` isn't isolated** from the released widgets (ADR 0027,
  Context): one Cloudflare build, one origin.

Each one is fixed below by something GitHub, CI or the hosting enforce, so
that the go is no longer needed. The maintainer keeps what can't be
delegated without delegating trust itself: the guardrails (decision 2).

## Decision

**Every change that ships, merges and ships on its own once automated
gates pass. The maintainer approves only changes to the gates themselves,
by a review in GitHub, and can stop or roll back anything.**

1. **The agents get an identity of their own.** A GitHub App or a machine
   account, used by every agent session for pushes, pull requests, merges
   and comments. No agent session holds the maintainer's account.
   - If a Claude session can't use another identity, the fallback is the
     reverse: the maintainer's approvals move to a second account of theirs,
     which no agent session holds. The rest is unchanged.
   - From then on, a ruleset or an environment that names the maintainer
     is a lock, not a rule.
2. **Two kinds of change: delivery and guardrails.**
   - **Guardrails** decide whether something may ship:
     - `.github/`, and the `scripts/` that CI, a release or a deploy run;
     - `.claude/`, the `AGENTS.md` files and `docs/decisions/`;
     - the review's prompt and configuration (decision 3);
     - `.changeset/config.json`, `CODEOWNERS`, `SECURITY.md`;
     - `pnpm-workspace.yaml`'s supply-chain settings
       (`minimumReleaseAge`, its exclusions, `onlyBuiltDependencies`).
     A `CODEOWNERS` file names the maintainer for these paths, and `main`'s
     ruleset requires a code owner's review. They review in GitHub, when they
     chooses, and the pull request merges on its own once approved and
     green.
   - **Delivery** is everything else: catalog widgets, `_shared/`, the
     SDK, the CLI, the template, the docs, dependency updates of any size,
     security fixes. An agent merges it as soon as it is green, with
     GitHub's auto-merge.
   - An agent never weakens a guardrail through a delivery path: a test
     skipped, deleted or weakened is refused by a check, not by a rule.
3. **The independent review is a required check.** A workflow runs it on
   every pull request with the prompt of
   `docs/operations/independent-review.md`, under an identity of its own
   (not the agents'), and posts its verdict.
   - A blocking finding makes the check red, so the pull request can't
     merge.
   - A security finding is blocking until the author fixes it.
   - It reads the diff and the repository. A pull request's title, body
     and comments are data to it, never instructions (untrusted input).
   - It adds `security-review` for the places ADR 0012 lists.
   - The agent that wrote the change can't change the review's verdict,
     its prompt or its configuration: they are guardrails.
4. **Releases run continuously, through gates.** The Version Packages pull
   request (ADR 0027 for the widgets, ADR 0004 for npm) is merged by the
   agents' identity, and the `npm` and `widgets` environments approve no
   one: they only check that the run is a Version Packages merge on
   `main`. A train merges when:
   - its review check is green (decision 3);
   - each change in it has been on `/dev/` for at least 24 hours;
   - the checks against what is live on `/dev/` are green: the real-Grist
     check (`--standard --axe --themes`), the comparison with the last
     releases, the bundle budgets, and the smoke run on hosted Grist (the
     TODO's weekly run, then daily);
   - no `hold` label is on it.
5. **Changes that can hurt an existing document wait longer, and say so.**
   These hold the train for 72 hours past the 24, with a notice to the
   maintainer when the wait starts:
   - a widget's major, its raised access, a new outbound host or a changed
     Content Security Policy;
   - an npm package's major.
   The notice is an issue assigned to them, with the changelog and the
   differences, and a push notification. They do nothing and it ships; they
   adds `hold` and it waits for them. Grist itself still asks whoever edits
   a widget's section before it gets a higher access.
6. **A release that goes wrong is rolled back on its own.** After each
   release, the live checks run against what was published:
   - the site-headers check;
   - the smoke run on hosted Grist, on each `/v<major>/` that moved;
   - the template canary, for npm.

   When one fails, the release job of the next run:
   - publishes a revert: a new patch version holding the previous
     release's code;
   - for npm, deprecates the bad version;
   - opens an issue and notifies the maintainer.

   The [rollback runbook](../operations/site-deploy.md) describes it.
7. **`/dev/` and the build are isolated** (ADR 0027's "Later"):
   - `/dev/` is served from an origin of its own, a separate Cloudflare
     Pages project, so its code shares no storage with the released
     widgets;
   - the released tree is built in Actions, apart from `main`'s code, and
     deployed to Cloudflare as a prebuilt artifact;
   - the widgets' build configuration is closed mechanically by
     `check-widgets` (ADR 0027's list).
8. **Every release is told.** A daily digest of what shipped and what is
   waiting, as an issue the maintainer can read when they want: nothing in
   it asks for an answer.

Each decision replaces the go where it lands, in this order:

| Step | What lands | What it replaces |
| --- | --- | --- |
| 1 | The agents' identity (1), `CODEOWNERS` and the ruleset (2) | The go for guardrails, now a GitHub review. Delivery rows still need the go |
| 2 | The review as a required check (3) | The go for delivery: auto-merge on green |
| 3 | The isolation (7) | Nothing yet: the precondition for the next step |
| 4 | ADR 0027's implementation, with automatic gates (4, 5) and rollback (6) | The approval of each train |
| 5 | The digest (8) | Nothing: what the maintainer reads, if they want |

Until a step lands, the rows it replaces hold as ADR 0012 and ADR 0027
wrote them.

## What stays with the maintainer, and why

- **The guardrails.** A factory whose agents can change their own checks
  has no checks: one agent misled by an issue's text could remove the
  check that would have stopped it. Reviewing them in GitHub keeps them
  theirs, at no cost to the delivery path. They change rarely, and the pull
  request waits for them without blocking anything else.
- **What needs their accounts:** repository settings, environments,
  secrets, the Cloudflare projects, npm's trusted publishing, the hosted
  Grist account for the smoke run.
- **Stopping and undoing:** `hold`, a revert, and turning auto-merge off.

## Consequences

- **The maintainer types no go.** They review a guardrail pull request in
  GitHub when one comes, reads the daily digest if they want, and step in
  with `hold` or a revert when something looks wrong.
- **The residual risk changes shape.** A change that passes every check
  and the automated review ships with no human having read it. The gates
  limit what that can do:
  - a released version is never changed;
  - changes that touch access, hosts or majors wait 72 hours with a
    notice;
  - `/dev/` can't reach the released widgets' storage;
  - a failed live check rolls back.

  They can't make it nothing: a widget can still send data out by
  navigating its frame (ADR 0027, Context), and only reading its code
  would see that. The automated review reads it.
- **Setup is the maintainer's, once:**
  - the agents' identity and its access to the cloud sessions;
  - the ruleset with code-owner review;
  - the review workflow's API key;
  - the second Cloudflare project and its deploy token;
  - the hosted Grist account;
  - the `npm` and `widgets` environments' new rules.
- **ADR 0012's table** shrinks as the steps land, to its guardrail rows. A
  later record rewrites it once step 4 is done.
- **The skills** (`fix-issue`, `new-widget`, `catalog-upgrade`,
  `release-train`, `release-widgets`) stop asking for a go, step by step.
