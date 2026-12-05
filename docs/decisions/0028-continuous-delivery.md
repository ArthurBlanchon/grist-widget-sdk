# 0028. Continuous delivery: approval by design, not by go

- **Status:** proposed
- **Date:** 2026-12-05
- **Amends:**
  - [ADR 0012](./0012-merge-authority.md): the maintainer's go in a session
    gives way to the controls below, as each step lands. The guardrails
    stay the maintainer's, by a review in GitHub.
  - [ADR 0027](./0027-widget-release-train.md): the train's approval
    becomes automatic gates. This is the record its "Later" section calls
    for, and its conditions are this record's steps 1 to 3 (below).
  - [ADR 0004](./0004-release-train.md): the npm packages ship
    continuously, through the same gates. Its "no bot token" is reversed:
    a release App pushes the Version Packages pull request, so CI runs on
    it (decision 5).
  - [Independent review](../operations/independent-review.md) and
    [untrusted input](../operations/untrusted-input.md): the review becomes
    a required check, and its check result is trusted as a check. Its
    comment's text stays data.

## Context

The maintainer wants the factory to run continuously, with no "go" typed
in a session for a change to merge or to ship. They keep reviewing, in
GitHub, the changes to the guardrails (their choice of 2026-12-05).

Today the go makes up for four things the architecture doesn't do:

- **GitHub can't tell an agent from the maintainer.** Agents act through
  the maintainer's account, the repository's owner. No ruleset or
  environment can hold a change for the maintainer: whatever they can do,
  an agent can.
- **An agent could change its own guardrails.** CI, the release, the
  rules agents follow and the checks a change must pass all sit in the
  repository an agent writes to.
- **The review is read by a person.** ADR 0012 has an independent review
  before a go, and the maintainer reads it.
- **`/dev/` isn't isolated** from the released widgets (ADR 0027,
  Context): one Cloudflare build, one origin.

Each one is fixed below by something GitHub, CI or the hosting enforce. A
rule that an agent merely keeps doesn't count: the agents' identity must be
unable to do what is forbidden.

## Decision

**Every change that ships merges and ships on its own once automated gates
pass. The maintainer approves only changes to the gates themselves, by a
review in GitHub, and can stop anything with a hold.**

1. **Identities, each able to do one thing.**
   - **The maintainer** keeps the owner account, which no agent session
     holds any longer.
   - **The agents** get an identity of their own with `write` access only
     (a GitHub App, or a machine account invited as a collaborator). They
     use it for pushes, pull requests, merges and comments, and also open
     the maintainer's own changes, since GitHub doesn't let anyone approve
     their own pull request.
   - **A release App** pushes the Version Packages pull request and
     `widgets-dist`. No session holds its key: only `main`'s release
     workflow does.
   - **A review App** posts the review's verdict (decision 3).
   - **The rulesets list no bypass actor**, so they bind the owner too:
     - `main`: a pull request, and every required check pinned to the
       integration that runs it (GitHub Actions, or the review App), so a
       status that another identity posts under a check's name doesn't
       count;
     - `changeset-release/**`: created and pushed by the release App only;
     - `widgets-dist` and `gh-pages`: no deletion and no force push, and
       updated only by the release App or the deploy workflow;
     - tags: as today.
   - **If the cloud sessions can't use another identity,** this record
     doesn't apply, and ADR 0012 and 0027 hold. Moving the repository to
     an organization is the other way to get there, with the agents at
     `write` and the maintainer as its owner. Leaving the owner account to
     the agents is not a way: a user-owned repository's owner can change
     every rule.
2. **What is delivery is listed; everything else is a guardrail.** A
   `guardrails` check enforces this. It runs from the base branch
   (`pull_request_target`, nothing from the pull request executed) and is
   required and pinned.
   - **A pull request is delivery** when:
     - its author is the agents' identity or `dependabot[bot]`, checked by
       identity, not by name;
     - and it changes only:
       - source and tests: `widgets/<slug>/src/`, `widgets/_shared/`'s
         `.ts`/`.tsx`/`.css` files outside its build files, and
         `packages/*/src/` and `packages/*/tests/`;
       - the template's `src/`;
       - specs and changelogs, by changesets: `SPEC.md` (no criterion
         removed), `.changeset/*.md` (added, never removed or lowered);
       - the docs: `apps/www/content/`, `docs/` outside `decisions/` and
         `operations/`, `catalog/`, `TODO.md`;
       - in a `package.json` or `pnpm-workspace.yaml`'s catalog: the
         version range of an existing dependency, from the registry;
       - in the lockfile: entries resolved from the registry, each older
         than `minimumReleaseAge` (the check reads its publish time, since
         a frozen install doesn't).
   - **Anything else needs the maintainer's approving review of the head
     commit.** That includes any other path, a new dependency's name, a
     criterion removed, and any other author (a fork, an outside
     contributor). The check reads that approval, so a push after it needs
     it again.
   - **A `version` changes only in the release App's Version Packages pull
     request,** approved or not.
   - **What a check can see of tests:** compared with the base, the test
     check refuses:
     - a skipping or failing marker added (`.skip`, `.only`, `.todo`,
       `skipIf`, `fails`);
     - fewer tests;
     - fewer `AC-n` tests than criteria.

     A weaker assertion is the review's to find (decision 3).
3. **The independent review is a required check that the pull request
   can't reach.**
   - **It runs on `pull_request_target`,** from the base branch's
     workflow, prompt and settings. It runs no code from the pull request.
     It loads no project settings, hooks, `CLAUDE.md`, `AGENTS.md` or MCP
     configuration from it, and reads the pull request as files. It runs
     only for delivery's authors: no review runs for a fork.
   - **The agent step holds only the model's key,** with read-only file
     tools and no network beyond the model's API. A separate step parses
     its verdict, then mints the review App's token and posts the check.
   - **The verdict is structured** (findings with severities), stored per
     head commit and bound to it. A re-run returns the stored verdict, and
     a new commit's review gets the earlier findings and must show each one
     resolved. The check fails closed on an error, a timeout or an output it
     can't parse.
   - **A blocking finding makes it red.** A security finding stays red
     until the author fixes it. The maintainer can overrule a finding by
     an approving review of the head commit that says why, which the check
     reads.
   - **Everything in the pull request is data to it:** the diff, code
     comments, specs, changesets, fixtures, the title, body and comments.
     It adds `security-review` for the places `independent-review.md`
     lists.
4. **Some changes wait longer, with a notice.** A check decides which,
   never the changeset's author. A change waits 72 hours past decision 5's
   24, and the maintainer is told when the wait starts, when it is:
   - **against a widget's last release** (`check-widgets`):
     - a column lost, renamed or retyped;
     - a raised access;
     - a new outbound host or a changed Content Security Policy;
     - a changed options version (ADR 0017);
     - a major changeset;
   - **npm-facing:** any change to `packages/**` or the template, other
     than an existing dependency's version range. Their code runs on other
     people's machines and in their CI (Consequences).

   The notice is an issue assigned to the maintainer, with the changelog,
   the differences and the diff, and a push notification. If they do
   nothing, it ships.
5. **Releases run continuously, from a commit that was ready.**
   - **The cut.** The train is cut from the newest commit of `main` whose
     changes are all ready: each merged at least 24 hours before (72 for
     decision 4's). The release App's Version Packages pull request is
     `changeset version` applied to that commit, and to nothing newer.
     Code merged after the cut waits for a later train.
   - **The gate checks, before merging it:**
     - its commits are the release App's;
     - it is reproducible: `changeset version` on the cut commit gives its
       head;
     - its review check is green;
     - the checks pass on the artifact built from its head: the real-Grist
       check (`--standard --axe --themes`), the comparison with the last
       releases, the bundle budgets, and a smoke run on hosted Grist. The
       artifact is served from the `/dev/` origin, under a path of its own,
       while they run;
     - no hold is set. The hold is a repository variable that only the
       owner account can set. It lasts across pull requests, and no other
       identity can lift it.
   - **The release** (ADR 0027, decision 2) runs in the `npm` or `widgets`
     environment with no reviewer. It checks through the API that the
     run's commit merges the release App's pull request, never from the
     commit's message. It then publishes the very artifact the checks
     passed on.
6. **A security fix has a short path, decided by a check.**
   - **It qualifies when** it is a Dependabot security update, or a pull
     request naming an advisory that the check verifies through GitHub's
     API. It must also change only manifests and the lockfile, within
     delivery's terms.
   - **Its train** is cut from the last release's commit with the fix
     applied on top, skipping the 24-hour wait. Nothing else that is
     pending rides along. If the fix doesn't apply there cleanly, it waits
     for the next train.
   - **An undisclosed vulnerability in this repository's code** is fixed
     in the advisory's private fork, by the maintainer's process
     (`SECURITY.md`), never in a public pull request. That fix would
     disclose it before its release.
7. **A release that goes wrong is undone where it is safe to.** After each
   release, the live checks run against what was published:
   - the site-headers check;
   - the smoke run on hosted Grist, on each `/v<major>/` that moved;
   - the template canary, for npm.

   A failure counts only if the same check passes on the previous release
   at the same time, which rules out an outage of hosted Grist. Then:
   - **A widget whose declaration, options version and major match its
     previous release's** gets a revert release at once: a new patch
     version holding the previous release's code, with no wait.
   - **Any other widget** has its release held, and the maintainer is
     told.
   - **An npm package** is the maintainer's to deprecate and to move
     `latest` back on. npm's trusted publishing grants no token for those,
     and ADR 0004 keeps none.
   - In every case, an issue says what failed. The runbook comes with step
     5 (TODO).
8. **`/dev/` and the build are isolated** (ADR 0027's "Later"):
   - `/dev/` is served from an origin of its own (a separate Cloudflare
     Pages project), so its code shares no storage with the released
     widgets;
   - the released tree is built in Actions, apart from `main`'s code, and
     deployed to Cloudflare as a prebuilt artifact;
   - `check-widgets` refuses `@plugin` and `@config` in a widget's CSS.
9. **Every release is told.** A daily digest of what shipped and what is
   waiting, as an issue the maintainer reads when they want: nothing in it
   asks for an answer.

**The steps.** Each step replaces the go where it lands, in this order. A
step lands only once the one before it has:

| Step | What lands | What it replaces |
| --- | --- | --- |
| 1 | The identities, the rulesets and the `guardrails` and test checks (decisions 1 and 2) | The go for the guardrails, now the maintainer's review in GitHub, after an independent review as today |
| 2 | The review as a required check (3) | Nothing yet: the maintainer still reads it before a go |
| 3 | The isolation (8) | Nothing yet |
| 4 | ADR 0027's implementation | Nothing yet: each train is still approved by a click (ADR 0027) |
| 5 | The cut, the gates, the waits and the hold (4, 5), the security path (6), the rollback (7), the digest (9) | Every remaining go and approval for delivery |

Until step 5 lands, ADR 0012's delivery rows and ADR 0027 hold as written,
for majors, access, hosts and npm-facing code as for the rest.

Each step's pull request carries its own threat model. Its review checks
the step against this record's rule: a rule that an agent merely keeps
doesn't count.

## What stays with the maintainer, and why

- **The guardrails.** A factory whose agents can change their own checks
  has no checks: one agent misled by an issue's text could remove the
  check that would have stopped it. The maintainer reviews them in GitHub,
  whenever they like. They change rarely, and while their pull request
  waits, nothing else is blocked.
- **Outside contributions,** which an agent never merges on its own
  (decision 2).
- **An undisclosed vulnerability's fix** (decision 6), and npm's
  deprecations (decision 7).
- **Accepting a widget request** (ADR 0020, unchanged). It is a choice of
  what to build, not of what to merge.
- **What needs their accounts:** repository settings, environments,
  secrets, the Cloudflare projects, npm's trusted publishing, the hosted
  Grist account.
- **Stopping and undoing:** the hold, a revert, and turning auto-merge
  off.

## Consequences

- **The maintainer types no go.**
  - They review a guardrail pull request in GitHub when one comes.
  - They read a notice or the daily digest if they want.
  - They step in with the hold or a revert when something looks wrong.
- **What ships unread.** Once step 5 lands, a change that passes every
  check and the automated review reaches people with no human having read
  it. That includes a fix that started from an anonymous issue: the
  issue's text is data (ADR 0020, untrusted input), but the change it
  leads to ships. The gates bound what that can do:
  - a released version never changes, by ruleset;
  - what ships is a commit that has been ready for a day, built once and
    checked as built;
  - changes to columns, access, hosts, options or majors, new
    dependencies, and every npm-facing change wait three more days, with a
    notice;
  - `/dev/` can't reach the released widgets' storage;
  - the guardrails are the maintainer's;
  - a confirmed failure rolls back where it safely can.
- **What the gates can't do:**
  - A widget can send data out by navigating its frame, which no CSP
    stops (ADR 0027, Context). Only reading its code would see that. The
    automated review may see it, and isn't sure to.
  - The review's prompt is public, and its model is of the agents'
    family: an attacker can rehearse against it.
  - Code from the CLI, the deploy script or the template runs on other
    people's machines and in their CI with their tokens. A deprecation
    can't undo what has already run. The 72-hour wait with a notice is
    the only human window for it.

  The maintainer accepts these by accepting this record.
- **Setup is the maintainer's, once:**
  - the agents' identity, and its access from the cloud sessions;
  - the release App and the review App, and the model's API key;
  - the rulesets;
  - the hold variable;
  - the second Cloudflare project and its deploy token;
  - the hosted Grist account;
  - the `npm` and `widgets` environments' new rules.
- **Records to update as the steps land:**
  - the statuses and README rows of ADRs 0004, 0012 and 0027 ("amended
    by 0028");
  - `independent-review.md` and `untrusted-input.md`;
  - `AGENTS.md`'s "Who merges what" (to its guardrail rows once step 5
    lands);
  - the skills (`fix-issue`, `new-widget`, `catalog-upgrade`,
    `release-train`, `release-widgets`), which stop asking for a go step
    by step.
