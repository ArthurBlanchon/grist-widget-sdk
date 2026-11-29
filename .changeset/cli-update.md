---
"create-grist-widget": minor
---

`create-grist-widget update`: one command and one pull request for an SDK update (ADR 0026).

- **What it does.** At `origin/dev` and with nothing uncommitted, it:
  - takes the newest `create-grist-widget` release that is at least 7 days old, with the `grist-widget-sdk` of the same number;
  - moves both in `package.json`, installs, and runs that release's `upgrade`;
  - commits on `update/create-grist-widget-<version>`, pushes it, and opens one pull request into `dev` with the `gh` CLI, listing what is left to change by hand.
- **Its options.** `--dry-run` says what it would take; `--no-pr` stops after the commit; `--min-age-days` sets the wait, 1 day or more.
- **The age exceptions.** It never adds a `minimumReleaseAgeExclude` entry. If the install changes `pnpm-workspace.yaml`'s exceptions, it stops and restores `package.json`.
- **The template's new `.github/workflows/sdk-update.yml`** checks each day whether a release is available. It tries the release on `dev`'s code in a read-only job (`update --files-only`, then `typecheck`, `lint` and `test`). A second job, which runs no package code, opens or updates one issue with the result, shown as text.
- **The template's Dependabot** no longer updates the two packages; its security alerts still come.

Existing widgets can run `pnpm exec create-grist-widget upgrade`. It writes `sdk-update.yml` and the new `dependabot.yml`. From then on, `pnpm exec create-grist-widget update` replaces the Dependabot pull request and the follow-up `upgrade`. A Dependabot pull request for the two packages that is still open can be closed.
