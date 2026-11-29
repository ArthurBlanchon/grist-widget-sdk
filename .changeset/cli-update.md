---
"create-grist-widget": minor
---

`create-grist-widget update`: one command and one pull request for an SDK update (ADR 0026).

- **What it does.** At `origin/dev` and with nothing uncommitted, it:
  - takes the newest `create-grist-widget` release that is at least 7 days old, with the `grist-widget-sdk` of the same number, neither deprecated, and no higher than npm's `latest`;
  - on a branch `update/create-grist-widget-<version>`, installs exactly that version of both (`pnpm add`), checks what got installed, and commits;
  - runs that release's `upgrade` on the clean tree, installs again, and commits;
  - pushes the branch and opens one pull request into `dev` with the `gh` CLI, listing what is left to change by hand.
- **Its options.** `--dry-run` says what it would take; `--no-pr` stops after the commits; `--branch` names the branch; `--min-age-days` makes the wait longer, never shorter than 7 days; `--json` prints one result line.
- **On a failure** it puts `dev` back as it was and drops the branch. It never adds a `minimumReleaseAgeExclude` entry: an install that does stops it.
- **The template's new `.github/workflows/sdk-update.yml`** checks each day whether a release is available. In a read-only job, it runs `update --try` on `dev`'s code (the same commits, kept local), then `typecheck`, `lint` and `test`. A second job, which runs no package code, opens or updates one issue with the result, shown as text, and closes it once `dev` is on that release.
- **The template's Dependabot** no longer updates the two packages; its security alerts still come.

Existing widgets can run `pnpm exec create-grist-widget upgrade`. It writes `sdk-update.yml` and the new `dependabot.yml`. Once that change is released to `main` (GitHub runs scheduled workflows, and Dependabot reads its configuration, from the default branch), `pnpm exec create-grist-widget update` replaces the Dependabot pull request and the follow-up `upgrade`. A Dependabot pull request for the two packages that is still open can then be closed.
