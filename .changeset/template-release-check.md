---
"create-grist-widget": minor
---

The template checks a release before and after it (ADR 0026):

- **`create-grist-widget release-check`**, a new command, runs on a widget repository's pull request into `main`. It builds the widget as the release does and compares it with the published `v<version>/`. It fails when the build changed and the version didn't, since the merge would publish nothing with every check green. It also fails when commits come after the one that set a new version, since they would be released without their changelog line.
- **The template's `ci.yml`** runs it in a new `release` job on pull requests into `main`. The same job runs `create-grist-widget check`, comparing the widget in a real Grist with its last release from `gh-pages`, reported and not failed on.
- **The template's `deploy.yml`** has a new read-only `verify` job. It runs `create-grist-widget verify-release --pages <owner/repo> --version <version>` after each release but the first.
- **`verify-release`** takes `--pages <owner/repo>` for a repository's GitHub Pages.
- **The Grist image** of `check` and `demo` is pinned by digest as well as by version.
- **The template** has `playwright` and `axe-core` in its devDependencies, and ignores `grist-check-output/`.
- **The deploy's build** now clones `gh-pages` beside the widget, not inside it. Inside, Tailwind read it and took class names from whatever was published, so a release's CSS depended on `gh-pages`. `release-check` refuses a `--site` inside the widget's folder, and defaults to `../site`.
- **A new version** must be higher than the newest published one, or `latest/` would move back.
- **The `main` ruleset** requires the `release` status as well as `check`.

Existing widgets can run `pnpm exec create-grist-widget upgrade`. It rewrites `ci.yml` and `deploy.yml` and adds the two devDependencies. Then, by hand:

- add `grist-check-output` to `.gitignore`, which is the widget's file;
- in a repository already protected, add `release` to the `main` ruleset's required status checks (Settings → Rules → main), since `protect` doesn't rewrite an existing ruleset.

The first release after the upgrade changes the widget's CSS once, since it no longer carries classes from `gh-pages`. So the first pull request into `main` needs a new version, even for a docs change. A Dependabot pull request opened on `main` now fails the release check when it changes the build: close it, and take the update through `dev`.
