# 0034. The solo factory: control at the release, speed everywhere else

- **Status:** accepted on its merge, on the maintainer's go of 2026-12-13
  for the target operating model
- **Amended by:** the maintainer's briefs of 2026-12-13 (below): pull
  requests run fast checks and `main` everything; the work left is issues;
  the agent launches a release, the maintainer approves it;
  then one scheduled run (decision 5)
- **Date:** 2026-12-13
- **Supersedes:** the process records [0004](../history/decisions/0004-release-train.md),
  [0012](../history/decisions/0012-merge-authority.md), [0020](../history/decisions/0020-agents-on-issues.md),
  [0024](../history/decisions/0024-release-0.8-before-m5-m7.md),
  [0026](../history/decisions/0026-one-maintenance-model.md),
  [0027](../history/decisions/0027-widget-release-train.md),
  [0028](../history/decisions/0028-continuous-delivery.md),
  [0029](../history/decisions/0029-releases-on-demand.md),
  [0030](../history/decisions/0030-process-and-releases.md),
  [0031](../history/decisions/0031-publication.md) (its two origins, `main` as dev and the
  `site` branch stay) and [0033](../history/decisions/0033-dependabot-replaced.md)

## Context

The repository is run by one developer steering one Claude Code thread at
a time, on Opus, by batches of improvement. Its process grew one incident
at a time:
- a session read 4,600 to 6,000 words before writing code, and over
  12,000 to merge a pull request with a warning;
- 11 workflows, about 3,000 lines of guardrails code, 33 records whose
  process ones amend each other;
- about 59 of the 97 merges into `main` from 2026-11-29 to 2026-12-13
  touched only the process.

It still missed what mattered: three failures ran out of any session's
sight (the Labels workflow, the weekly real-Grist run, 0.9.1's provenance
asset), because runs belong to the agents' account and nobody is notified.
And 158 runs sat at "action_required", waiting on the maintainer for work
they had not launched.

Since [ADR 0031](../history/decisions/0031-publication.md), `main` serves only
`dev.gristwidgets.com`. What protects the people using the widgets is the
release: the `npm` and `publication` environments, the rulesets, the
install's defences and the widgets' checks. Control can sit there.

The maintainer's references are T3 Code's rules (MIT): do not preserve
complexity because it exists, rules are defaults, a budget on the agents'
context, docs rewritten rather than appended, one problem per pull
request, one required check, a release launched by a human.

## Decision

1. **The objective** heads `AGENTS.md`: a widget works in real Grist at
   the version its user installed; nothing reaches npm, the site or an
   installed widget without the maintainer's release; the install's
   defences hold. Everything else serves speed.
2. **A batch:** the maintainer's brief, a plan of ten lines at most, their
   go for the batch, small pull requests merged on their own `gate`,
   `main`'s run followed until green after the last one, and a close in
   the conversation.
3. **Merging:** an ordinary green pull request is the agent's. A sensitive
   one (`AGENTS.md` lists the paths) is the agent's after one review by a
   fresh Opus subagent; a short verification follows only a blocking
   finding. Sonnet is used for broad, mechanical passes, never as a lock.
   A change to the rules (`AGENTS.md`, the decision records, the
   procedures) is sensitive too, and merges only when the batch's plan
   named it before the maintainer's go, or on their go on the pull request.
   A weakened install defence is the maintainer's alone. A test is never
   skipped, deleted or weakened to get a check green.
4. **Releasing:** the agent prepares the versions and changelogs, has the
   release review run (a fresh Opus subagent, the whole diff since the
   last release, naming the commit it read) and merges. The maintainer
   launches the release at that commit and approves its environment. No
   bot pushes a release pull request, no go names a commit, and there is
   no freeze after a merge. Until the CI batch makes the release a launch
   at a commit, no release is prepared.
5. **Nothing waits on the maintainer unless they launched it.** No
   Dependabot version or security update pull requests (its alerts stay,
   they launch nothing); dependency updates are a batch the maintainer
   asks for. No scheduled run but one: each night `grist-nightly.yml` asks
   the latest Grist what the SDK's tests are judged on, and keeps one issue
   up to date while it answers otherwise. A run nobody reads was the
   trouble with the others: this one stays green and waits on nobody, and
   what it finds is an issue, where the work left already is.
6. **What breaks on `main` is seen by the session:** it waits for
   `main`'s run after a series of merges, and each session starts from the
   repository's state (`pnpm status`).
7. **Docs are budgeted and rewritten in place.** `AGENTS.md` about 1,000
   words; no plan, log or pull request summary committed.
   A decision in force is rewritten in place when it changes; git keeps
   its history. The process records above move to `docs/history/`.
8. **The site** shows the catalog's widgets only: no external widget.
   The six reference repositories are left as they are; they stay a
   compatibility check of the SDK in CI, outside the site.
9. **Models through the maintainer's subscription only, and no extra
   GitHub App** (from [ADR 0029](../history/decisions/0029-releases-on-demand.md) and the
   maintainer's brief), unchanged.

## Consequences

- A defect can sit on `main`, so on dev, until the release review reads
  it: the price of merging without a review per warning.
- An agent may misjudge a path as ordinary and skip a review; the release
  review reads everything before it reaches anyone.
- A new Grist that changes a cell a widget reads or writes is seen the
  next night. One that breaks a widget otherwise, or a dependency fix, is
  seen at the next batch that runs the check.
- The migration ran in batches: these rules first, the site, CI without
  crons or waiting runs, `pnpm status`, the docs' diet, then a first
  release on the new cycle. Until each lands, the older mechanics it
  replaces stay in the files and this record decides.

## Amendment, 2026-12-13

A pull request took about 14 minutes: 6.5 of CI, 3.5 of them in the
real-Grist check, and 7 waiting for `main`'s run before the next merge.
Following T3 Code:
- **Pull requests run fast checks; `main` runs everything.** A pull
  request runs the jobs its diff needs, the widgets' static checks
  included; a push to `main` runs every job, the smokes, React 18, the
  size budget and the widgets in a real Grist too, each commit in its own
  run. `dependency-review` and `changeset` stay on pull requests;
  `supply-chain` runs on both, and on `main` judges each commit as it
  landed, since pull requests no longer merge up to date. A widget or the SDK is proven in a real Grist before its
  release, no longer before its merge
  ([testing.md](../operations/testing.md)).
- **Merges chain.** A pull request merges once its `gate` is green, not
  up to date with `main`; the session waits for `main`'s run once, after
  the last merge of a series, and fixes or reverts a red one at once,
  but for a pull request the maintainer merged past `supply-chain`. A
  release is prepared and handed over only at a green `main`.
- **The work left is GitHub issues,** not `TODO.md`: a pull request that
  finishes one closes it. No label, template or format is added.

The price: a defect only the slow checks find lands on `main`, possibly
under later merges, and is fixed or reverted there before any release.

## Amendment, 2026-12-13: the agent launches, the maintainer approves

The maintainer's brief: the agent launches, the maintainer only
approves, as well informed as possible before they do.
- **The agent launches `release.yml` and `publish.yml`,** at the commit
  the release review read, once `main`'s `ci` is green there. Their
  `plan` accepts the maintainer or `vars.RELEASE_AGENT`, the agents'
  account, which only the maintainer sets; unset, only the maintainer
  launches. `plan` also refuses a commit whose `ci` run on `main` isn't a
  success.
- **Merging goes on while a release waits** (2026-12-25): a launch takes
  the release's commit even once `main` moved past it. A dispatched run is
  `main`'s tip's, so the launch is refused when `main` changed how it
  releases since, or, for npm, what the packages are made of: npm's
  provenance names the run's commit, so that is the one built and tagged.
  A publication builds the release's commit itself
  ([releasing.md](../operations/releasing.md#merging-meanwhile)).
  Launching from a tag instead would need the environments to take more
  than `main`.
- **The maintainer approves the `npm` or `publication` environment,**
  after the run's approval brief (`scripts/release/approval-brief.mjs`):
  the versions and channels, the pull request and its release review,
  `main`'s `ci`, the changelogs, what can't be taken back, and where to
  try it. The agent posts its link and its own summary in the
  conversation and on the release pull request. Agents still never
  approve, reject or cancel a deployment, nor change a repository
  variable.

This departs from the Context's "a release launched by a human": the
launch is the agent's, the approval stays the maintainer's. So decision
4's launch is the agent's, and decision 5 reads: nothing
waits on the maintainer unless they asked for it. The price: a
compromised agents' account can start a release run, which still waits
for the maintainer's approval and publishes nothing without it.
