---
name: release-widgets
description: Prepare the release of the grist-widget-sdk catalog widgets whose build changed since their last release - versions, changelogs, one pull request and its release review, merged for the maintainer to launch, then each release checked live. Use when the maintainer asks for a widget release, for a widget security fix, or when asked to release, publish or ship catalog widgets.
---

# Release catalog widgets

Background: [site-deploy.md](../../../docs/operations/site-deploy.md#the-publication),
[ADR 0013](../../../docs/decisions/0013-widget-channels.md),
[ADR 0034](../../../docs/decisions/0034-the-solo-factory.md).

Only on the maintainer's brief (at once for a security fix). A widget's
release is a publication: the agent prepares the pull request and merges
it at the commit its release review read; the maintainer launches
`publish.yml` at that commit and approves its `publication` environment.
Never launch it, and never approve, reject or cancel a deployment (a hook
refuses these). A version, once released, is published for good: in doubt
between a minor and a major, a major.

## Steps

1. **Find the widgets whose build changed.** Paths don't tell (the SDK,
   `widgets/_shared/` and the lockfile reach every bundle): the build
   does. On a clean checkout of `main`, as the publication builds:

   ```bash
   pnpm install --frozen-lockfile && pnpm --filter grist-widget-sdk build
   pnpm --filter "./widgets/*" --if-present run build
   git fetch --depth=1 origin widgets-dist && git worktree add <dir> FETCH_HEAD
   node scripts/widgets/unreleased.mjs <dir> --summary
   ```

   It lists each widget whose `dist/` differs from its release, and each
   whose demo is stale (a patch; its changelog says what the demo shows).
2. **Choose each version** as
   [`widgets/AGENTS.md`](../../../widgets/AGENTS.md)'s Versions says.
3. **Write each changelog entry** on top of the widget's `CHANGELOG.md`:
   `## x.y.z (date)`, then what changed for its users ("the map loads
   faster"), never pasted from an issue or a package's notes.
4. **Raise the site's version** (`apps/www/package.json`, a patch unless
   the site changed more): without it nothing is released.
5. **Open one pull request** with every widget released: the widgets,
   their versions and why. Read the comparison with the last releases in
   `main`'s last `ci` run (the `widgets` jobs' summaries; a pull request
   has none) and say, for every change on screen, whether it is intended.
6. **The release review**
   ([independent-review.md](../../../docs/operations/independent-review.md#the-release-review)):
   bring the branch up to date with `main`; a fresh Opus subagent reads,
   for each widget, everything its build takes in since the commit its
   last `release.json` names, and the site since the last publication.
   Post its report and answer every finding. A defect is fixed on `main`
   in its own pull request, reviewed, then the release review runs again.
7. **Merge at the reviewed commit,** pinned:
   `gh api -X PUT repos/ArthurBlanchon/grist-widget-sdk/pulls/<n>/merge -f sha=<reviewed head> -f merge_method=squash`.
   Merge nothing else into `main` until the publication ran: `plan`
   accepts only `main`'s tip.
8. **Once `main`'s `ci` run on the merge is green,** hand it to the
   maintainer (red: nothing; fix or revert, then a new pull request): the
   review's link, and

   ```bash
   gh workflow run publish.yml --ref main -f sha=<the merge commit>
   ```

   They launch it and approve `publication`; a failed run is re-run at
   the same commit.
9. **Check each release is served,** on both origins:

   ```bash
   node packages/create-grist-widget/bin/create-grist-widget.mjs verify-release \
     https://gristwidgets.com/widgets/<slug>/<version>/ \
     --channel https://gristwidgets.com/widgets/<slug>/v<major>/ \
     --channel https://gristwidgets.com/widgets/<slug>/latest/ --version <version>
   ```

   Then `/widgets/catalog.json` lists the version and the widget's page
   shows its entry. Run it again on the GitHub Pages origin
   (site-deploy.md, "Two origins"). A missing version is a red release.
10. **Tell the issues** it ships: for each widget,
    `git log --first-parent --format=%s <its last release.json's commit>..<merge> -- widgets/<slug>`
    gives the pull requests; each one's `Closes #n` (in its body) gets one
    comment naming the version.
