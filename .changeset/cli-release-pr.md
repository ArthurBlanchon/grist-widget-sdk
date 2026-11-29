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
- **The first release's reset** (`grist-widget-deploy reset-branches`)
  - It deletes only the branches whose history is unrelated to `main`'s, the ones a "Use this template" copy inherits.
  - A branch made from `main` stays.
  - `dev` is fast-forwarded to `main`. It is force-reset only when its history is unrelated to `main`'s, and is otherwise left as it is.
  - It no longer deletes, or force-pushes over, the widget's own work.
- **`update`** shares the push and pull request code with `release`.

Existing widgets can run `pnpm exec create-grist-widget upgrade`. `pnpm release` behaves the new way as soon as the widget depends on this version, since the command comes with `create-grist-widget` itself. Only the docs in the template's README and AGENTS.md change.
