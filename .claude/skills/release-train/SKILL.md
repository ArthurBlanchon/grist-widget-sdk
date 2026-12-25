---
name: release-train
description: Release grist-widget-sdk and create-grist-widget to npm - the release pull request with its versions and changelogs, its release review, the merge at the reviewed commit, and the launch at that commit for the maintainer to approve, at once for a security fix. Use when the maintainer asks to release the SDK or the CLI, or to publish them to npm.
---

# The npm release

Background: [releasing.md](../../../docs/operations/releasing.md) and
[ADR 0034](../../../docs/decisions/0034-the-solo-factory.md).

Only on the maintainer's brief (at once for a security fix). The agent
prepares, merges and launches; the maintainer approves the `npm`
environment. Never approve, reject or cancel a deployment, nor change a
repository variable (a hook refuses these), never publish by hand, and
never add a token.

1. **Branch from `main`.** A dependency update that ships already has
   its changeset (`catalog-upgrade`).
2. **Version the packages:** `pnpm run version-packages`. It raises both
   versions together (`.changeset/config.json`'s `fixed`) and writes
   their `CHANGELOG.md` entries from the changesets. Read the entries as a
   widget's author would: what changed, and for the template what an
   existing widget has to do. A wrong entry is fixed in its
   `.changeset/*.md`: reset to the commit before versioning, fix it,
   version again. During `0.x`, a breaking change is a minor.
3. **Open the release pull request,** its body from
   `node scripts/release/notes.mjs version-pr`.
4. **The release review**
   ([independent-review.md](../../../docs/operations/independent-review.md#the-release-review)):
   bring the branch up to date with `main`, then a fresh Opus subagent
   reads everything the release ships since the last one, and names the
   full head it read. Post its report under `## Release review` and answer
   every finding. A defect in what ships is fixed on `main` in its own pull
   request, reviewed the same way, then the release review runs again.
5. **Merge at the reviewed commit,** pinned:

   ```bash
   gh api -X PUT repos/ArthurBlanchon/grist-widget-sdk/pulls/<n>/merge -f sha=<reviewed head> -f merge_method=squash
   ```

   Its branch must still be up to date with `main`. Others then merge as
   usual, but a change to the SDK, the CLI, the template, the lockfile, a
   root file or `release.yml`'s own scripts waits for the launch, which it
   would get refused
   ([merging meanwhile](../../../docs/operations/releasing.md#merging-meanwhile)).
6. **Wait for `main`'s `ci` run on the merge.** Red: launch nothing; fix
   or revert on `main`, then a new release pull request. Green: launch
   (`plan` refuses a run before ci is green there):

   ```bash
   gh workflow run release.yml --ref main -f sha=<the merge commit>
   ```

7. **Hand it to the maintainer,** once its `brief` job wrote the
   approval brief in the run's summary, in the conversation and on the
   release pull request: the run's link; the brief's key lines (versions,
   review, ci); what changes for users; the main risk; what you would
   look at before approving. Then wait for their approval. A failed run
   is re-run at the same commit, never launched again; a run whose only
   failure is `brief`, after `publish` succeeded, is not re-run.
8. **Verify, once it ran:**

   ```bash
   npm view grist-widget-sdk version
   npm view create-grist-widget version
   ```

   Then the Releases page, and `template-canary.yml`'s run, which must be
   green. Widgets install a version once it is a day old: two releases
   hours apart would have them install one already replaced.
