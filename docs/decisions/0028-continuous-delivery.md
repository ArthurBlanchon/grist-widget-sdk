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
    the agents' identity pushes the Version Packages pull request, so CI
    runs on it (decision 5).
  - [Independent review](../operations/independent-review.md) and
    [untrusted input](../operations/untrusted-input.md): the review becomes
    a required check, and its check result is trusted as a check; its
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

Each one is fixed below by something GitHub, CI or the hosting enforce.

## Decision

**Every change that ships merges and ships on its own once automated gates
pass. The maintainer approves only changes to the gates themselves, by a
review in GitHub, and can stop anything with `hold`.**

1. **The agents get an identity of their own, with `write` access only.**
   - The maintainer keeps the owner account, which no agent session holds
     any longer.
   - The agents use a separate identity (a GitHub App, or a machine
     account invited as a `write` collaborator) for pushes, pull requests,
     merges and comments.
   - `main`'s ruleset lists no bypass actor, so it binds the owner too.
   - If the cloud sessions can't use another identity, this record doesn't
     apply, and ADR 0012 and 0027 hold. Moving the repository to an
     organization is the other way to get there, with the agents at
     `write` and the maintainer as its owner. Leaving the owner account to
     the agents is not a way: a user-owned repository's owner can change
     every rule.
2. **The guardrails need the maintainer's review in GitHub.** Two
   mechanisms enforce it.
   - **Whole paths, by `CODEOWNERS`** (narrowed from today's `*`):
     - `.github/` (the workflows, the review's prompt and `CODEOWNERS`
       itself), all of `scripts/`, `.githooks/`;
     - `.claude/`, every `AGENTS.md` and `CLAUDE.md`, `docs/decisions/`,
       `docs/operations/independent-review.md` and `untrusted-input.md`;
     - `turbo.json`, `.npmrc`, `.changeset/config.json`, `SECURITY.md`;
     - the build configuration:
       - every `vite.config.*`, `vitest.config.*`, `postcss.config.*`,
         `.postcssrc*`, `tailwind.config.*` and `eslint.config.*`;
       - `widgets/_shared/vite.ts`, `csp.mjs`, `plugin-api*` and
         `components.json`;
       - `apps/www`'s build configuration.
   - **Content within shared files, by a `guardrails` check** (itself in
     `.github/`). It fails unless the maintainer has approved the head
     commit, for a pull request that changes any of:
     - in any `package.json`: its scripts, `bin`, `exports`,
       `publishConfig`, `files` or lifecycle hooks;
     - in `pnpm-workspace.yaml`: anything but a catalog or override
       version range from the registry. That covers `minimumReleaseAge`,
       `allowBuilds`, a new catalog entry, and any `npm:`, `git`, `file`
       or `link` specifier;
     - in the lockfile: a package resolved from anywhere but the registry.
   - **A version changes only in the Version Packages pull request.** The
     check refuses a `version` change in any `package.json` elsewhere,
     approved or not.
   - **The ruleset requires a code owner's review,** dismisses stale
     approvals, and requires approval of the most recent push. A push
     after the maintainer's approval then needs it again.
   - **Delivery is everything else:** widgets, `_shared/` code, the SDK,
     the CLI, the template, the docs, dependency updates. An agent merges
     it with GitHub's auto-merge once every required check is green.
   - **What a check can see of tests:** `check-widgets` and a test check
     refuse a `.skip`, `.only` or `.todo` added, a test file deleted, and
     fewer `AC-n` tests than criteria. A weaker assertion is the review's
     to find (decision 3).
3. **The independent review is a required check that the pull request
   can't reach.**
   - **It runs on `pull_request_target`,** from the base branch's
     workflow, prompt and settings. It runs no code from the pull request.
     It loads no project settings, hooks, `CLAUDE.md`, `AGENTS.md` or MCP
     configuration from it, and reads the pull request as files.
   - **Its identity is a GitHub App of its own,** neither the agents' nor
     the maintainer's. The ruleset requires the check from that App only,
     so a status that any other identity posts under its name doesn't
     count.
   - **Its secrets** (the model's API key, the App's key) are environment
     secrets that only `main`'s workflows can reach.
   - **Its verdict** is structured (findings with severities) and bound to
     the head commit. The check fails closed on an error, a timeout or an
     output it can't parse.
   - **A blocking finding makes it red.** A security finding stays red
     until the author fixes it. If the author disputes it, the pull request
     waits for the maintainer.
   - **Everything in the pull request is data to it:** the diff, code
     comments, specs, changesets, fixtures, the title, body and comments.
     It adds `security-review` for the places ADR 0012 lists.
4. **Some changes wait longer, with a notice.** A check decides which,
   never the changeset's author. A change waits 72 hours past decision 5's
   24, and the maintainer is told when the wait starts, when it is:
   - **against a widget's last release** (`check-widgets`):
     - a column lost, renamed or retyped;
     - a raised access;
     - a new outbound host or a changed Content Security Policy;
     - a changed options version (ADR 0017);
     - a major changeset;
   - **npm-facing:** any change to `packages/core/src`,
     `packages/create-grist-widget/` or the template. Their code runs on
     other people's machines and in their CI (Consequences).

   The notice is an issue assigned to the maintainer, with the changelog,
   the differences and the diff, and a push notification. If they do
   nothing, it ships.
5. **Releases run continuously, through gates.**
   - **The agents' identity pushes the Version Packages pull request** (ADR
     0004 reversed), so CI runs on it. Its token is an environment secret
     that only `main`'s release workflow can reach.
   - **The train takes the changesets that are ready.** Those are the
     changesets on `main` for 24 hours (72 for decision 4's), and no
     younger ones: the version job sets the younger ones aside. Merges in
     between can't starve it.
   - **It merges on its own when:**
     - its review check is green;
     - the checks against what is live on `/dev/` are green: the real-Grist
       check (`--standard --axe --themes`), the comparison with the last
       releases, the bundle budgets, and a smoke run on hosted Grist;
     - it isn't held. The gate reads the label's events: whatever its
       current labels, a train is held while the maintainer's account's
       last `hold` event is an addition. Another identity removing `hold`
       releases nothing.
   - **The release job** (ADR 0027, decision 2) runs in the `npm` or
     `widgets` environment with no reviewer. It checks, through the API,
     that the run's commit is the merge of a pull request from
     `changeset-release/main` opened by the agents' identity, never from
     the commit's message. It builds the approved head.
6. **A security fix has a short path.**
   - **A public advisory** (a dependency's, from Dependabot or `pnpm
     audit`): the fix is delivery. Its train skips the 24-hour wait. The
     changesets that would hold it (decision 4's) are set aside as ADR
     0027's decision 7 says, and it ships once its review and live checks
     are green.
   - **An undisclosed vulnerability in this repository's code** is fixed
     in the advisory's private fork, by the maintainer's process
     (`SECURITY.md`), never in a public pull request. That fix would
     disclose it before its release.
7. **A release that goes wrong is undone where it is safe to.** After each
   release, the live checks run against what was published:
   - the site-headers check;
   - the smoke run on hosted Grist, on each `/v<major>/` that moved;
   - the template canary, for npm.

   A failure counts once a second run, 30 minutes later, confirms it.
   Then:
   - **A widget whose options version didn't change between the two
     releases** gets a revert release at once: a new patch version holding
     the previous release's code, with no wait. Otherwise, the old code
     might not read options the new version wrote. The release is held, and
     the maintainer is told.
   - **An npm package** has its bad version deprecated. A revert release
     follows on its own only when the bad version was a patch. Otherwise,
     reverting would remove an API someone may already use, so the
     maintainer is told.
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
| 1 | The agents' identity, `CODEOWNERS` narrowed, the `guardrails` check and the ruleset (decisions 1 and 2) | The go for the guardrails, now a review in GitHub |
| 2 | The review as a required check (3) | Nothing yet: the maintainer still reads it before a go |
| 3 | The isolation (8) | Nothing yet |
| 4 | ADR 0027's implementation | Nothing yet: each train is still approved by a click (ADR 0027) |
| 5 | The automatic gates, the waits and `hold` (4, 5), the security path (6), the rollback (7), the digest (9) | Every remaining go and approval for delivery |

Until step 5 lands, ADR 0012's delivery rows and ADR 0027 hold as written,
for majors, access, hosts and npm-facing code as for the rest.

## What stays with the maintainer, and why

- **The guardrails.** A factory whose agents can change their own checks
  has no checks: one agent misled by an issue's text could remove the
  check that would have stopped it. The maintainer reviews them in GitHub,
  whenever they like. They change rarely, and while their pull request
  waits, nothing else is blocked.
- **An undisclosed vulnerability's fix** (decision 6).
- **Accepting a widget request** (ADR 0020, unchanged). It is a choice of
  what to build, not of what to merge.
- **What needs their accounts:** repository settings, environments,
  secrets, the Cloudflare projects, npm's trusted publishing, the hosted
  Grist account.
- **Stopping and undoing:** `hold`, a revert, and turning auto-merge off.

## Consequences

- **The maintainer types no go.**
  - They review a guardrail pull request in GitHub when one comes.
  - They read a notice or the daily digest if they want.
  - They step in with `hold` or a revert when something looks wrong.
- **What ships unread.** Once step 5 lands, a change that passes every
  check and the automated review reaches people with no human having read
  it. That includes a fix that started from an anonymous issue: the
  issue's text is data (ADR 0020, untrusted input), but the change it
  leads to ships. The gates bound what that can do:
  - a released version never changes;
  - changes to columns, access, hosts, options or majors, and every
    npm-facing change, wait three more days, with a notice;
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
  - the review's App and its API key;
  - the ruleset;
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
