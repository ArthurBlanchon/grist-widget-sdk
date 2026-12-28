---
name: release
description: Release grist-widget-sdk - the site with the catalog's widgets, and the SDK and the CLI on npm when they changed, under one number - from the waiting changesets to the checks once live. Use when the maintainer asks to release, publish or ship the site, a widget, the SDK or the CLI, at once for a security fix.
---

# A release

Background: [releasing.md](../../../docs/operations/releasing.md),
[site-deploy.md](../../../docs/operations/site-deploy.md#the-publication),
[ADR 0038](../../../docs/decisions/0038-one-number-one-address.md).

Only on the maintainer's brief (at once for a security fix). The agent
prepares, merges and launches; the maintainer approves. Never approve,
reject or cancel a deployment, nor change a repository variable (a hook
refuses these), never publish by hand, never add a token.

1. **Branch from `main`,** then read the log since the last release: a change of
   the SDK, `widgets/_shared/` or the page a document saves (`saved.mjs`,
   `csp.mjs` in `packages/create-grist-widget/src/`) that a widget's users would
   notice, and that no changeset names for it, gets one, a security fix above
   all: no saved copy is told otherwise. A release of the site alone takes one
   for `www`.
2. **Version it all:** `pnpm run version-packages`. Read each entry as the
   person using it: what changed, for a widget's author what to do. A wrong
   one is fixed in its `.changeset/*.md`: reset, fix it, version again. The one
   everybody must read goes first in its section.
3. **Open the pull request,** its body from
   `node scripts/release/notes.mjs version-pr`. Add, for each `visual:` line in the
   logs of the `widgets` jobs of `main`'s last green `ci` run
   (`gh api repos/ArthurBlanchon/grist-widget-sdk/actions/jobs/<id>/logs`),
   whether the diff explains the change on screen; one it doesn't, the
   maintainer opens in the jobs' screenshots.
4. **The release review**
   ([independent-review.md](../../../docs/operations/independent-review.md#the-release-review)):
   first, if the Kanban, the Gantt or the Chart builder changed, their
   [long trials](https://github.com/ArthurBlanchon/grist-widget-sdk/tree/claude/stable-round/trials/stable-round),
   once. Bring the branch up to date with `main`; a fresh Opus subagent reads
   everything that ships since the last release and names the full head. Post
   it under `## Release review`; answer every finding. A defect is fixed on
   `main` in its own pull request, reviewed the same way, then the review runs
   again.
5. **Merge at the reviewed commit,** still up to date with `main`:

   ```bash
   gh api -X PUT repos/ArthurBlanchon/grist-widget-sdk/pulls/<n>/merge -f sha=<reviewed head> -f merge_method=squash
   ```

   Others then merge, but what would refuse the launch
   ([merging meanwhile](../../../docs/operations/releasing.md#merging-meanwhile)).
6. **Launch once `main`'s `ci` run on the merge is green** (red: fix or revert,
   then a new release pull request), both, npm first, whatever changed:

   ```bash
   gh workflow run release.yml --ref main -f sha=<the merge commit>
   gh workflow run publish.yml --ref main -f sha=<the merge commit>
   ```

7. **Hand it to the maintainer** once each `brief` job wrote its brief, in the
   conversation and on the pull request: the link of each run that waits for
   them, npm first (`release.yml` ends green, without a brief, when npm needs
   nothing); the brief's key lines; what changes for users; the main risk; what
   to look at. Then wait. npm rejected: don't ask for the site. What they reject
   isn't reverted: the correction takes the next number. A failed run is re-run
   ([which jobs](../../../docs/operations/site-deploy.md#the-publication)),
   never launched again; not when only `brief` failed after `publish` succeeded.
8. **Check it is live:**
   - npm, if published: `npm view grist-widget-sdk version`, the CLI's, the Releases page,
     `template-canary.yml`'s run;
   - each widget that changed, one if none did, on both origins (site-deploy.md, "Two origins"):

     ```bash
     node packages/create-grist-widget/bin/create-grist-widget.mjs verify-release \
       https://gristwidgets.com/widgets/<slug>/v0/ --version <version>
     ```

     and its page shows its entry.
9. **Tell the issues** it ships: each pull request's `Closes #n` gets one
   comment naming the version.
