# 0028. Continuous delivery: approval by design, not by go

- **Status:** superseded by [0034](../../decisions/0034-the-solo-factory.md) (2026-12-13); before that, accepted, on the maintainer's go of 2026-12-05 on #193;
  amended on 2026-12-06, at the maintainer's direction, to create no
  GitHub App (decisions 1, 3, 4 and 6); amended by
  [ADR 0029](./0029-releases-on-demand.md): no release ships on its own,
  no model runs in CI (decisions 4 to 8, and the steps);
  amended on the maintainer's go of 2026-12-06 on #202: the `guardrails` and `tests` checks run on
  `pull_request` and `pull_request_review`, with no privileged trigger:
  their workflow as the pull request's merge commit has it, their checker
  as `main`'s tip has it, which reads the pull request as data. So decision
  1's "workflows that run from `main` (`pull_request_target`,
  `workflow_run`)" and decision 3's "a review starts a workflow whose run
  re-runs the check" no longer hold: a review runs the check itself.
  `.github/CODEOWNERS` gives `.github/` and `scripts/` to the maintainer,
  and `main`'s ruleset requires the code owner's review there, so a pull
  request that changes the workflows needs their approval; the check fails
  closed when CODEOWNERS isn't in force on `main` (`guardrails.md`);
  amended on 2026-12-06 (#203): CODEOWNERS gives the maintainer every path
  where a change is a guardrail by its path alone, not only `.github/` and
  `scripts/`. Decision 1's "no identity but the owner has the `workflows`
  [...] permission" isn't met: the agents' identity pushes through the
  Claude GitHub App, which holds it. Until it is, a forged check stays
  possible, so the check alone approves nothing: ADR 0012 and `AGENTS.md`'s
  "Who merges what" govern what only the check guards, since a rule that
  an agent merely keeps doesn't count (`guardrails.md`, "A forged check");
  amended by [ADR 0030](./0030-process-and-releases.md): decision 3's
  delivery takes in npm-facing code, the CLI's security modules included
  (so they leave "What stays with the maintainer"), and a widget's change
  that breaks, raises access or reads options differently (its `src/` and
  spec; its `index.html`, `public/` and `csp:` stay guarded); what builds, checks, packs or deploys stays a guardrail;
  amended by [ADR 0031](./0031-publication.md), in force since the first
  publication (#223, 2026-12-12): decision 9's isolation is the dev
  origin; step 2's approvals by pull request give way to warnings;
  decision 1's identity is met but for the Claude GitHub App's
  `workflows`, accepted for good (`maintainer-setup.md`)
- **Date:** 2026-12-05
- **Amends:**
  - [ADR 0012](./0012-merge-authority.md): the maintainer's go in a session
    gives way to the controls below, as each step lands. The guardrails
    stay the maintainer's, by their approval in GitHub.
  - [ADR 0027](./0027-widget-release-train.md): the train's approval
    becomes automatic gates. This is the record its "Later" section calls
    for, and its conditions are this record's steps 1 to 4 (below).
  - [ADR 0004](./0004-release-train.md): the npm packages ship
    continuously, through the same gates. Its "no bot token" stands.
  - [Independent review](../../operations/independent-review.md) and
    [untrusted input](../../operations/untrusted-input.md): the review becomes
    a required check, and its check result is trusted as a check. Its
    comment's text stays data.

## Context

The maintainer wants the factory to run continuously, with no "go" typed
in a session for a change to merge or to ship. They keep approving, in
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
- **Merged code runs next to credentials,** and `/dev/` isn't isolated
  from the released widgets (ADR 0027, Context).

Each one is fixed below by something GitHub, CI or the hosting enforce.
**A rule that an agent merely keeps doesn't count:** whatever this record
forbids, the agents' identity, and the code agents merge, must be unable to
do.

## Decision

**Every change that ships merges and ships on its own once automated gates
pass. The maintainer approves only changes to the gates themselves, in
GitHub, and can stop anything with a hold.**

1. **Identities, each able to do one thing.**
   - **The maintainer** keeps the owner account. Its tokens are revoked
     from every agent surface: cloud sessions, local Claude Code sessions,
     browser and computer-use agents, and the claude.ai GitHub
     integration. A workflow reports every approval, merge or push made by
     the owner account, one by one and in a daily list from GitHub's API,
     so a token left behind shows.
   - **The agents** get an identity of their own with `write` access: a
     machine account (`ai-agent-b`), not an App. They use
     it for pushes, pull requests, merges and comments. They also open the
     maintainer's own changes, since GitHub doesn't let anyone approve
     their own pull request.
   - **No GitHub App is created** (amended 2026-12-06: the design stays
     simple). GitHub Actions is the only other actor:
     - **the checks** (`guardrails`, `tests` and, at step 3, `review`)
       are jobs of workflows that run from `main` (`pull_request_target`,
       `workflow_run`), so GitHub Actions reports them itself;
     - **no workflow grants `checks: write` or `statuses: write`**, and
       every workflow sets its permissions at the top. No job can then
       post a check or a status under another name. A test holds it;
     - **the release jobs** push the Version Packages pull request and a
       revert release's pull request (decision 8) with `GITHUB_TOKEN`, as
       today, and `widgets-dist` with its deploy key (below).
   - **No identity but the owner** has the `workflows`, `administration`,
     `secrets`, `variables` or `environments` permission. An agent then
     can't add or change a workflow, which is what reports the checks.
     The one exception is `widgets-dist`'s deploy key (below): a write
     deploy key can push any branch no ruleset covers, workflows
     included. It lives only in an environment for `main`, and only the
     release job's last step, after its checks, holds it.
   - **The rulesets:**
     - `main`: a pull request, and `gate`, `guardrails`, `tests` and
       `review` from GitHub Actions, with no bypass actor;
     - `widgets-dist` and `gh-pages`: created, updated, deleted or
       force-pushed by a deploy key only, with no other bypass;
     - tags: as today.

     A ruleset can't name GitHub Actions alone as a branch's pusher, and
     an older workflow version, dispatched from a branch, pushes as GitHub
     Actions too. So `widgets-dist` takes its one deploy key, held in an
     environment for `main` alone, which only the release job names. That
     `widgets-dist` holds only new versions rests on the release job's
     code (a guardrail) as well.
   - **If any agent surface keeps the owner's token,** this record doesn't
     apply, and ADR 0012 and 0027 hold. Moving the repository to an
     organization is the other way to get there, with the agents at
     `write` and the maintainer as its owner.
2. **Credentials never meet merged code.** A job that holds a write token,
   an npm OIDC token or a deploy token:
   - installs no dependency;
   - runs no code but the guardrails' own: workflows, and scripts in
     `scripts/` that use Node's built-ins only.

   Everything else runs in jobs with no credential and no write
   permission:
   - builds, tests, `changeset version` and the site build;
   - their outputs pass on as artifacts, each with its run ID and digest
     recorded. The job that pushes or publishes checks both.

   Packages are published from tarballs packed without credentials, with
   lifecycle scripts off. The deployed tree's routing files (`_headers`,
   `_redirects`, `_worker.js`, `functions/`) come from guardrail code
   only: a build whose output contains one is refused.

   Today's workflows break this rule in places: `release-widgets`,
   `version-pr`, `publish`, the template canary and the site build. Since
   agents already merge docs and widget patches, fixing them comes first
   (step 1).
3. **What is delivery is listed; everything else is a guardrail.** The
   `guardrails` check enforces it. It is computed from the base branch
   and reads the pull request as data, running none of it, and GitHub
   Actions reports it.
   - **The check runs again** when the pull request changes, and when the
     maintainer reviews it (a review starts a workflow whose run re-runs
     the check, from the base branch).
   - **A pull request is delivery when:**
     - its author is the agents' identity or `dependabot[bot]` (checked by
       identity), and none of its commits came from a fork;
     - and it changes only:
       - **source and tests:**
         - `widgets/<slug>/src/`;
         - `widgets/_shared/` outside `vite.ts`, what it imports,
           `testing.ts`, `csp.mjs`, `plugin-api*` and `components.json`;
         - `packages/*/src/` and `packages/*/tests/`, apart from the CLI's
           security modules (`protect`, `deploy`, `age-exceptions`,
           `release-check`, `verify-release`, `upgrade`) and `bin/`;
         - the template's `src/`;
       - **specs and changesets:** `SPEC.md` with no criterion removed, and
         `.changeset/*.md` added (never removed or lowered);
       - **docs:** `apps/www/content/`, `docs/` outside `decisions/` and
         `operations/`, `catalog/`, and `TODO.md` where a done item is
         removed. An item added or changed is an instruction to agents,
         and so a guardrail;
       - **dependency versions:** an existing direct dependency's range,
         and the lockfile it gives, if:
         - every resolved package comes from the registry;
         - its `integrity` matches the registry's;
         - it is older than `minimumReleaseAge` (read from its publish
           time, since a frozen install doesn't check);
         - no alias, git, file or URL specifier is used.
   - **Anything else needs the maintainer's approving review of the head
     commit.** That includes a new direct dependency, a new widget's first
     pull request (a new `vite.config.ts`, `index.html` and package
     names), a criterion removed, and any other author.
   - **A `version` changes only in the Version Packages pull request,**
     whose author is `github-actions[bot]`. Its changelogs aren't
     delivery, so it needs the maintainer's approval of its head commit
     until step 6.
   - **The `tests` check is static.** Compared with the base, it refuses a
     skipping or failing marker added (`.skip`, `.only`, `.todo`,
     `skipIf`, `fails`), fewer test calls, and fewer `AC-n` tests than
     criteria. It misses tests made in loops or `it.each`, and weaker
     assertions or criteria: those are the review's (decision 4). A test
     removed on purpose (an SDK major dropping names, a criterion
     retired, calls folded into one `it.each`) passes with the
     maintainer's approving review of the head commit, as a guardrail
     does (amended at step 2: with no bypass on `main`'s ruleset, it
     could never merge otherwise).
4. **The independent review is a required check that the pull request
   can't reach.**
   - **It runs from the base branch's workflow, prompt and settings.** It
     runs no code from the pull request. It loads no project settings,
     hooks, `CLAUDE.md`, `AGENTS.md` or MCP configuration from it, and
     reads it as files.
   - **The agent step has nothing to leak but the model's key:**
     - read-only file tools, and no network beyond the model's API;
     - `permissions: {}`, and a checkout without persisted credentials.
   - **A separate step turns the verdict into the check.** It parses the
     verdict's structured fields (findings with severities), scans them for
     secrets, and reports only them, as the `review` job's result.
   - **Verdicts are stored** by head commit and by patch, across pull
     requests. A re-run, a rebase or a new pull request with the same
     change gets the stored verdict. A new commit's review gets the earlier
     findings and must show each one resolved. The check fails closed on
     an error, a timeout or an output it can't parse.
   - **A blocking finding makes it red.** A security finding stays red
     until the author fixes it. The maintainer can overrule a finding by
     an approving review of the head commit that says why.
   - **Everything in the pull request is data to it:** the diff, code
     comments, specs, changesets, fixtures, the title, body and comments.
     It adds `security-review` for the places `independent-review.md`
     lists.
   - **A fork's pull request** is reviewed once the maintainer approves
     it, and merges on that approval and a green review.
5. **Some changes wait 72 hours, with a notice.** A check decides which,
   never the changeset's author. Instead of 24 hours (decision 6), a
   change waits 72 hours from its merge, and the maintainer is told when
   it merges, when it is:
   - **against a widget's last release** (`check-widgets`):
     - a column lost, renamed or retyped;
     - a raised access;
     - a new outbound host or a changed Content Security Policy;
     - a changed options version (ADR 0017);
     - a major changeset;
   - **npm-facing:** any change to `packages/**` or the template. That
     includes the range of a published package's runtime or peer
     dependency, which people's package managers resolve outside this
     repository's age check.

   The notice is an issue assigned to the maintainer, with the changelog,
   the differences and the diff, and a push notification. If they do
   nothing, it ships.
6. **Releases run continuously, from a commit that was ready.**
   - **The cut.** The train is cut from the newest commit of `main` whose
     changes have all waited their time: 24 hours, or 72 (decision 5).
     `changeset version` runs on that commit, and on nothing newer, in a
     job without credentials. The release job opens its result as the
     Version Packages pull request, with `GITHUB_TOKEN`, and starts its
     checks itself (`workflow_dispatch`, which `GITHUB_TOKEN` may start).
     Code merged after the cut waits for a later train.
   - **The release job's pull requests are their own class.** They aren't
     delivery under decision 3. They merge when:
     - their author is `github-actions[bot]`;
     - they are reproducible: `changeset version` on the cut commit gives
       their head, whoever pushed to their branch;
     - their review check is green;
     - the checks pass on the artifact built from their head:
       - the real-Grist check (`--standard --axe --themes`);
       - the comparison with the last releases;
       - the bundle budgets;
       - a smoke run on hosted Grist.

       The artifact is served from the `/dev/` origin, under a path of its
       own, while they run;
     - no hold is set. The hold is a repository variable, which only the
       owner account can set (decision 1). It lasts across pull requests.
   - **The release** (ADR 0027, decision 2) runs in the `npm` or `widgets`
     environment with no reviewer. It checks, through the API, that the
     run's commit merges such a pull request (never from the
     commit's message), and that no hold is set. It then publishes the
     artifact the checks passed on, matched by run ID and digest.
7. **A security fix has a short path, decided by a check.**
   - **It qualifies when** it is a Dependabot security update, or a pull
     request naming an advisory for which the check verifies, through
     GitHub's API, that:
     - the advisory concerns a package the pull request changes;
     - the old version is in its vulnerable range;
     - the new version is patched.

     It must change only manifests and the lockfile, within delivery's
     terms. A fixed version younger than `minimumReleaseAge` can't take
     this path (ADR 0006).
   - **Its train** is cut from the last release's commit with the fix
     applied on top, and doesn't wait 24 hours. Nothing else that is
     pending rides along. If the fix doesn't apply there cleanly, it waits
     for the next train. An npm-facing fix still waits 72 hours.
   - **An undisclosed vulnerability in this repository's code** is fixed
     in the advisory's private fork, by the maintainer's process
     (`SECURITY.md`), never in a public pull request. That fix would
     disclose it before its release.
8. **A release that goes wrong is undone where it is safe to.** After each
   release, the live checks run against what was published:
   - the site-headers check;
   - the smoke run on hosted Grist, on each `/v<major>/` that moved;
   - the template canary, for npm.

   A failure counts only if the same check passes on the previous release
   at the same time, which rules out an outage of hosted Grist. Then:
   - **A widget whose declaration, options version and major match its
     previous release's** gets a revert release at once. The release job
     opens a pull request that versions the previous release's code as a
     new patch, reproducible like a train, with no wait.
   - **Any other widget** has its release held, and the maintainer is
     told.
   - **An npm package** is the maintainer's to deprecate and to move
     `latest` back on. npm's trusted publishing grants no token for those,
     and ADR 0004 keeps none.
   - In every case, an issue says what failed. The runbook comes with step
     6 (TODO).
9. **`/dev/` is isolated** (ADR 0027's "Later"):
   - `/dev/` is served from an origin of its own (a separate Cloudflare
     Pages project), so its code shares no storage with the released
     widgets;
   - the released tree is built in Actions, apart from `main`'s code, and
     deployed to Cloudflare as a prebuilt artifact (decision 2);
   - `check-widgets` refuses `@plugin` and `@config` in a widget's CSS.
10. **Every release is told.** A daily digest lists:
    - what shipped and what is waiting;
    - every action made by the owner account (decision 1).

    It is an issue the maintainer reads when they want: nothing in it asks
    for an answer.

**The steps.** Each step replaces the go where it lands, in this order. A
step lands only once the one before it has:

| Step | What lands | What it replaces |
| --- | --- | --- |
| 1 | Credentials apart from merged code (2) | Nothing: it closes today's exposure |
| 2 | The identities, the rulesets, and the `guardrails` and `tests` checks (1, 3) | The go for the guardrails, now the maintainer's approval in GitHub, after an independent review as today |
| 3 | The review as a required check (4) | Nothing yet: the maintainer still reads it before a go |
| 4 | The isolation (9) | Nothing yet |
| 5 | ADR 0027's implementation | Nothing yet: each train is still approved by a click (ADR 0027) |
| 6 | The cut, the gates, the waits and the hold (5, 6), the security path (7), the rollback (8), the digest (10) | Every remaining go and approval for delivery |

Until step 6 lands, ADR 0012's delivery rows and ADR 0027 hold as written,
for majors, access, hosts and npm-facing code as for the rest. The `npm`
and `widgets` environments keep their reviewer until then.

Each step's pull request carries its own threat model. Its review checks
the step against this record's rule: a rule that an agent merely keeps
doesn't count.

## What stays with the maintainer, and why

- **The guardrails.** A factory whose agents can change their own checks
  has no checks: one agent misled by an issue's text could remove the
  check that would have stopped it. The maintainer approves them in
  GitHub, whenever they like. While such a pull request waits, nothing
  else is blocked. They include:
  - the CLI's security modules, which are the guardrails of every widget
    repository made with it;
  - new direct dependencies and new widgets.
- **Outside contributions** (decision 4).
- **An undisclosed vulnerability's fix** (decision 7), and npm's
  deprecations (decision 8).
- **Accepting a widget request** (ADR 0020, unchanged). It is a choice of
  what to build, not of what to merge.
- **What needs their accounts:** repository settings, environments,
  secrets, variables, the Cloudflare projects, npm's trusted publishing,
  the hosted Grist account.
- **Stopping and undoing:** the hold, a revert, and turning auto-merge
  off.

## Consequences

- **The maintainer types no go.**
  - They approve a guardrail pull request in GitHub when one comes.
  - They read a notice or the daily digest if they want.
  - They step in with the hold or a revert when something looks wrong.
- **What ships unread.** Once step 6 lands, a change that passes every
  check and the automated review reaches people with no human having read
  it. That includes a fix that started from an anonymous issue: the
  issue's text is data (ADR 0020, untrusted input), but the change it
  leads to ships. The gates bound what that can do:
  - merged code never runs next to a credential;
  - what ships is a commit that has waited its time, built once and
    checked as built;
  - changes to columns, access, hosts, options or majors, and every
    npm-facing change, wait three days, with a notice;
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
  - An agent that re-pushes an outside contribution as its own work is
    seen only by the automated review: the check reads the pull
    request's author and head repository, not where its commits came
    from.

  The maintainer accepts these by accepting this record.
- **Setup is the maintainer's,** each item at the step that needs it:
  - the owner's tokens revoked from every agent surface;
  - the agents' identity;
  - `widgets-dist`'s deploy key, and the model's API key;
  - the rulesets;
  - the hold variable;
  - the second Cloudflare project and its deploy token;
  - the hosted Grist account;
  - the `npm` and `widgets` environments' reviewers removed, only once
    step 6 has landed.
- **Records to update as the steps land:**
  - the statuses and README rows of ADRs 0004, 0012 and 0027 ("amended
    by 0028");
  - `independent-review.md` and `untrusted-input.md`;
  - `AGENTS.md`'s "Who merges what" (to its guardrail rows once step 6
    lands);
  - the skills (`fix-issue`, `new-widget`, `catalog-upgrade`,
    `release-train`, `release-widgets`), which stop asking for a go step
    by step.
