---
"create-grist-widget": minor
---

`create-grist-widget release` opens a pull request into `dev` instead of committing on `dev` (ADR 0026, decision 4). The deploy's first-release reset no longer loses work.

- **`pnpm release <patch|minor|major>`**
  - It runs at `origin/dev`, on `dev` or on a branch made from it, with nothing uncommitted.
  - It writes the version and the `CHANGELOG.md` entry as before, then commits on a new branch `release/v<version>`.
  - It pushes that branch and opens its pull request into `dev` with the `gh` CLI. Without `gh`, it prints the link.
  - Once that pull request is merged, the `dev` → `main` pull request is the release, as before.
  - Options:
    - `--branch <name>` names the branch, for an agent kept to branches of its own;
    - `--no-pr` stops after the commit.
  - If the push is refused, the commit stays on its branch and git's message is shown.
  - The changelog takes a pull request merged with a merge commit under its title, as it does a squashed one.
  - The entry notes, as a comment, the commit the release was made from. `release-check` then fails when a commit reached `dev` after it and isn't in the changelog, which a squash merge of the release's pull request would otherwise hide.
- **The first release's reset** (`grist-widget-deploy reset-branches`)
  - It deletes only what a "Use this template" copy inherits: a branch whose history is unrelated to `main`'s and is a single parentless commit.
  - A branch made from `main` stays.
  - `dev` is fast-forwarded to `main`. It is force-reset only when it is such an inherited commit, and is otherwise left as it is.
  - A `dev` with work on top of an inherited commit, or an orphan branch with a history of its own, is kept too.
  - It no longer deletes, or force-pushes over, the widget's own work. Its deletes and its reset go out with a lease, so a push made while it runs is never lost.
  - When `dev` is kept, the deploy's summary says why, and says to bring `main` into it with a pull request.
- **`update`** shares the push and pull request code with `release`:
  - the branch is pushed by its full name;
  - `--branch` refuses `gh-pages` and names starting with `refs/`, `heads/`, `remotes/` or `origin/`;
  - the pull request is opened on `origin`'s repository, with `gh pr create --repo`.

Existing widgets get the new `pnpm release` as soon as they depend on this version, since the command comes with `create-grist-widget` itself. `pnpm exec create-grist-widget upgrade` brings the template's AGENTS.md up to date. The README is the widget's own: its "Release" steps are worth updating by hand (`pnpm release` now opens a pull request into `dev`, to merge before the `dev` → `main` one).
