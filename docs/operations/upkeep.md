# Upkeep

> Read this when the maintainer asks for upkeep. Nothing runs on a
> schedule ([ADR 0034](../decisions/0034-the-solo-factory.md)): each run
> is a skill, on the maintainer's brief, and reads
> [untrusted input](./untrusted-input.md) first. Its pull request or its
> issues are its record.

| Run | What | Skill |
| --- | --- | --- |
| Dependency updates | The agent's own pull request moving the patch and minor versions old enough to install, the whole catalog checked in a real Grist and compared with its last releases | `catalog-upgrade` |
| A security fix | A Dependabot alert's fixed version, once 7 days old ([ADR 0006](../decisions/0006-dependency-age.md): sooner is the maintainer's call, never an exclude entry); updated, then released. A vulnerability in our own code goes to a private advisory (`SECURITY.md`) | `catalog-upgrade`, then `release-widgets` |
| A release | The widgets whose build differs from their release (`scripts/widgets/unreleased.mjs`); the SDK and the CLI | `release-widgets`; `release-train` |
| A category's review | A catalog category against the state of the art, findings as issues | `sota-review` |
| New issues | Labelled, reproduced, criteria proposed | `triage-issue` |

## Held by hand

Dependabot opens no pull request; its alerts stay. What its ignore list
held is now taken by hand, in an update the maintainer asks for:
- **eslint and `@eslint/js` majors:** `apps/www` lints through
  `eslint-config-next`, whose plugins crash on eslint 10, so it stays on
  eslint 9 while the other workspaces move (CI's `lint (www)` job shows
  the crash);
- **TypeScript 7:** not before `typescript-eslint` and tsup's d.ts build
  support it.

After a milestone or a first release on a new cycle, a short look back:
what slowed the work, each as a `TODO.md` item.
