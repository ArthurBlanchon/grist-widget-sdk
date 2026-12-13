# 0034. The solo factory: control at the release, speed everywhere else

- **Status:** accepted on its merge, on the maintainer's go of 2026-12-13
  for the target operating model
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
   go for the batch, small pull requests, each merge followed until
   `main`'s run on it is green, and a close in the conversation.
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
   scheduled run; no Dependabot version or security update pull requests
   (its alerts stay, they launch nothing); dependency updates are a batch
   the maintainer asks for.
6. **What breaks on `main` is seen by the session:** it waits for the run
   of each merge, and each session starts from the repository's state
   (`pnpm status`, a later batch).
7. **Docs are budgeted and rewritten in place.** `AGENTS.md` about 1,000
   words, `TODO.md` 600; no plan, log or pull request summary committed.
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
- A new Grist that breaks a widget, or a dependency fix, is seen at the
  next batch that runs the check, not within a week by a cron.
- The migration runs in batches (`TODO.md`): these rules first, the site,
  CI without crons or waiting runs, `pnpm status`, the docs' diet, then
  a first release on the new cycle. Until each lands, the older
  mechanics it replaces stay in the files and this record decides.
