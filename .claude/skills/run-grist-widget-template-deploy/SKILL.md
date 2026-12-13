---
name: run-grist-widget-template-deploy
description: Scaffold a widget via `npm create grist-widget`, push it to a real GitHub repo, and verify the bundled two-channel GitHub Pages deploy pipeline (release + dev channels) actually goes live. Use when asked to run, test, verify, or live-check the grist-widget-sdk deploy workflow, the create-grist-widget CLI's deploy pipeline, or a scaffolded widget's Pages deployment.
---

# Live-check the template's deploy

`driver.sh`, next to this file, scaffolds a widget from the published
`create-grist-widget` package, pushes it to a GitHub repository you name,
and polls the public Pages URLs until the release channel (`/v<version>/`,
`/latest/`) and the dev channel (`/dev/`, with its self-reload) answer.
It is a live test of the product on real GitHub. The code's own
regression test, against a local bare repository with no network, is
`bash scripts/smoke/template-deploy.sh` in `grist-widget-sdk`; it can't
catch a stale npm package or a repository-settings problem.

## Before you run it

1. **A repository for this test only,** empty or disposable: the driver
   force-pushes `main` when its first push is refused.
2. **The Claude GitHub App** installed on it, so the session can push.
3. **`node`, `npm` and `git`** with push access to it. No `gh` and no
   token: the driver uses only `git` (push, `ls-remote`) and `curl` on the
   public URLs.

## Run

From the directory where the new project folder should land:

```bash
bash .claude/skills/run-grist-widget-template-deploy/driver.sh <widget-name> <git-remote-url>
```

- `<widget-name>`: a bare name, lowercase letters, digits and hyphens
  (`live-deploy-check`), never a path: the CLI refuses one.
- `<git-remote-url>`: `https://github.com/<owner>/<repo>.git`.

It pauses twice for a step in GitHub's settings, and says what to click:

1. **Before the first push:** Settings → Actions → General → Workflow
   permissions → **Read and write permissions**. Otherwise the first
   deploy's push to `gh-pages` fails with a 403.
2. **Once the first run has made `gh-pages`:** Settings → Pages → Source
   → **Deploy from a branch** → `gh-pages`, folder `/ (root)`. Never
   `main`: it serves the unbuilt source, a blank page with a
   `/src/main.tsx` 404, while the workflow reports success. Check this
   first when a page comes up blank.

Then it polls every 15 s for up to 10 minutes (Pages can take a minute or
two), pushes a `dev` branch, and checks `/dev/version.json` and the
self-reload snippet. Success ends with:

```
== OK — release + dev channels are both live:
   https://<owner>.github.io/<repo>/v0.0.1/
   https://<owner>.github.io/<repo>/latest/
   https://<owner>.github.io/<repo>/dev/
```

A non-zero exit names the URL or branch that never came up: read the
failed run in the repository's Actions tab.

## Gotchas

- **The order of the two settings matters:** write permissions before the
  first push; the Pages source only once `gh-pages` exists.
- **With `gh` available,** the two settings could be scripted
  (`gh api -X PUT repos/<owner>/<repo>/actions/permissions/workflow -f default_workflow_permissions=write`,
  `gh api -X POST repos/<owner>/<repo>/pages -f "source[branch]=gh-pages" -f "source[path]=/"`);
  untested, so check before relying on them.
- **The published package can be older than the source.** If a change to
  `packages/create-grist-widget/src/deploy.mjs` or the template's
  workflows isn't released yet, the scaffold lacks it and later steps fail
  confusingly. Compare with `npm view create-grist-widget version` before
  blaming the driver.
