---
name: release-train
description: Prepare the npm release of grist-widget-sdk and create-grist-widget - the release pull request with its versions and changelogs, its release review, and the merge at the reviewed commit - for the maintainer to launch, at once for a security fix. Use when the maintainer asks to release the SDK or the CLI, or to publish them to npm.
---

# The npm release

Background: [releasing.md](../../../docs/operations/releasing.md) and
[ADR 0034](../../../docs/decisions/0034-the-solo-factory.md).

Only on the maintainer's brief (at once for a security fix). The agent
prepares and merges the release pull request; the maintainer launches
`release.yml` at the merge commit and approves its `npm` environment.
Never launch `release.yml` or `publish.yml`, never approve, reject or
cancel a deployment (a hook refuses these), never publish by hand, and never
add a token.

1. **Branch from `main`.** When dependency updates reached a published
   package since the last release, add the routine changeset and commit
   it:

   ```bash
   node scripts/release/routine-changeset.mjs           # dry run
   node scripts/release/routine-changeset.mjs --write   # .changeset/routine-dependencies.md
   ```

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
   reads everything the release ships since the highest
   `grist-widget-sdk@` tag, and names the head it read. Post its report
   and answer every finding. A defect in what ships is fixed on `main` in
   its own pull request, reviewed the same way, then the release review
   runs again.
5. **Merge at the reviewed commit,** pinned:

   ```bash
   gh api -X PUT repos/ArthurBlanchon/grist-widget-sdk/pulls/<n>/merge -f sha=<reviewed head> -f merge_method=squash
   ```

   Merge nothing else into `main` until the release ran: its `plan` job
   accepts only `main`'s tip.
6. **Hand it to the maintainer:** the review's link, and the command with
   the merge commit:

   ```bash
   gh workflow run release.yml --ref main -f sha=<the merge commit>
   ```

   They launch it (or *Run workflow* in the Actions tab) and approve the
   `npm` environment of that run. A failed run is re-run, never launched
   again.
7. **Verify, once they say it ran:**

   ```bash
   npm view grist-widget-sdk version
   npm view create-grist-widget version
   ```

   Then the Releases page, and `template-canary.yml`'s run, which must be
   green. Widgets install a version once it is a day old: two releases
   hours apart would have them install one already replaced.

After it, `upgrade-reference-widgets` when the maintainer asks.
