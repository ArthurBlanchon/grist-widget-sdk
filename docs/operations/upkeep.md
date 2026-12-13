# Upkeep

> Read this when the maintainer asks for upkeep, or to see what the
> catalog's upkeep is (plan 0.8, M5 item 16).

Work starts from the maintainer's brief, in a conversation: no scheduled
task starts a session on its own (`AGENTS.md`). The catalog stays current
through the kinds of run below, each run by a skill in `.claude/skills/`,
when the maintainer asks for it. Each run writes its line in
[the upkeep log](./upkeep-log.md) (a line added there is no warning, ADR
0030), with its other changes or in a docs pull request, and reads
[untrusted input](./untrusted-input.md) first.

| Run | What | Skill | Merged by |
| --- | --- | --- | --- |
| The week's updates, from Dependabot's `routine` pull request | The patch and minor updates, the whole catalog checked in a real Grist and compared with its last releases | `catalog-upgrade` | The agent, once green; with a warning (a new dependency, a build or check tool's major), after an independent review ([ADR 0031](../history/decisions/0031-publication.md)); the maintainer's go for what the check blocks (`pnpm-workspace.yaml`'s defences, a lockfile it can't vouch for) |
| A widget release | The widgets whose build differs from their release (`scripts/widgets/unreleased.mjs`, which CI's summary also runs on each pull request): versions raised, changelogs written, the site's version, a publication ([ADR 0026](../history/decisions/0026-one-maintenance-model.md)) | `release-widgets` | The agent, after its release review; the maintainer's approval of `publication` releases it, with the site ([ADR 0031](../history/decisions/0031-publication.md)) |
| A security fix in a widget's dependency, once the fixed version is 7 days old | Updated and released ([ADR 0006](../decisions/0006-dependency-age.md): sooner is the maintainer's decision alone, never an exclude entry) | `catalog-upgrade`, then `release-widgets` | As a release; an undisclosed vulnerability in the widget's own code in a private security advisory, on the maintainer's go (`SECURITY.md`) |
| A category's review | A catalog category against the state of the art, findings opened as issues | `sota-review` | Nothing to merge: issues only ([ADR 0020](../history/decisions/0020-agents-on-issues.md)) |
| New issues | Labelled, reproduced, criteria proposed | `triage-issue` | Nothing to merge: labels and comments ([ADR 0020](../history/decisions/0020-agents-on-issues.md)) |

The categories: visualisation; data-entry; documents, planning and maps.

## Rules

- **Dependabot's own pull requests are the input.** The updates run takes
  the open `routine` one; it opens its own only to replace one behind
  `main` or in conflict, with the same versions
  ([ADR 0033](../history/decisions/0033-dependabot-replaced.md)).
- **The age check holds** ([ADR 0006](../decisions/0006-dependency-age.md)):
  a version installs once it is 7 days old; a younger one waits for a
  later run.
- **Nothing commits onto Dependabot's branches** ([releasing](./releasing.md)).
- **After each milestone, a retro:** what slowed the work down (a missing
  check, a flaky job, a rule nobody could follow), each as an item in
  `TODO.md`.
