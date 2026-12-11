---
name: release-train
description: Prepare and run the npm release of grist-widget-sdk and create-grist-widget (the Version Packages pull request), or an out-of-band security release. Use when asked to release, cut the train, publish to npm, or merge the Version Packages PR.
---

# The release train

Background: [`docs/operations/releasing.md`](../../../docs/operations/releasing.md)
and [ADR 0004](../../../docs/decisions/0004-release-train.md).

Publishing needs the maintainer: their approval of the `npm` environment
is the release ([ADR 0031](../../../docs/decisions/0031-publication.md)),
and that environment only runs on `main`. Never publish by hand, never
approve a deployment, and never add a token to make a bot push run CI.

1. **Check what the release carries.** Open the "Version Packages" pull
   request and read its changelog entries as a widget owner would: each
   one says what changed and, for the template, what an existing widget
   has to do. Fix a wrong entry in its `.changeset/*.md`, in a pull
   request into `main`.
2. **Add the routine changeset for Dependabot updates,** if any reached a
   published package:

   ```bash
   node scripts/release/routine-changeset.mjs           # dry run: what it would write
   node scripts/release/routine-changeset.mjs --write   # .changeset/routine-dependencies.md
   ```

   Commit it in a pull request into `main`. Once it merges, the Version
   Packages pull request includes it.
3. **Get the Version Packages pull request green.** Its CI runs wait for
   approval, because it was pushed with `GITHUB_TOKEN`: ask the maintainer
   to approve them, or re-run them from the Actions tab if you can.
4. **Post its release review**
   ([independent-review.md](../../../docs/operations/independent-review.md#the-release-review)):
   everything the release ships since the last one, not only its diff,
   and answer it. Merge only once the maintainer has said, in the
   session, that the `npm` environment requires their review; until then,
   on their go naming the reviewed head (`AGENTS.md`). Then merge,
   pinned to the reviewed head (`-f sha=<head>`), only while the head is
   that commit and contains `main`'s tip. Just before the merge, disarm any auto-merge into `main` (one would merge
   behind the release)
   (`gh api "repos/ArthurBlanchon/grist-widget-sdk/pulls?base=main&state=open&per_page=100" --jq '.[] | select(.auto_merge) | .number'`
   lists them), and list them again right after it. After it, merge nothing into `main` until `release.yml` on
   the merge commit has published (`AGENTS.md`'s freeze).
   The `publish` job of `release.yml` then waits for the maintainer's
   approval of the `npm` environment (one per release): give them the
   run's link and the review's. It publishes both packages over OIDC and
   tags them. A release they refuse is reverted.
5. **Verify:**

   ```bash
   npm view grist-widget-sdk version
   npm view create-grist-widget version
   ```

   The template canary (`.github/workflows/template-canary.yml`) runs on
   the tagged commit, and the site-headers check runs after the deploy.
   Both must be green.
6. **A day later,** once pnpm's 24-hour age check allows it, move the
   reference widgets onto the release: the `upgrade-reference-widgets`
   skill.

A security fix doesn't wait for the next release: steps 1 to 5 as soon
as the fix is merged.
