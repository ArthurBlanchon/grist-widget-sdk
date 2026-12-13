---
name: release-train
description: Prepare the npm release of grist-widget-sdk and create-grist-widget (the release pull request, versions and changelogs) for the maintainer to launch, or an out-of-band security release. Use when asked to release, cut the train, or publish to npm.
---

# The npm release

Background: [`docs/operations/releasing.md`](../../../docs/operations/releasing.md)
and [ADR 0034](../../../docs/decisions/0034-the-solo-factory.md).

The maintainer launches the release, at a commit you name, and approves its
`npm` environment. Never launch `release.yml` yourself: its `plan` job fails
for anyone else, and a hook refuses the call. Never publish by hand, and
never add a token.

1. **Branch from `main`, and add the routine changeset** if the release
   carries dependency updates that reached a published package, then
   commit it:

   ```bash
   node scripts/release/routine-changeset.mjs           # dry run: what it would write
   node scripts/release/routine-changeset.mjs --write   # .changeset/routine-dependencies.md
   ```

2. **Version the packages:** `pnpm run version-packages`. It raises both
   versions together and writes their `CHANGELOG.md` entries, consuming
   the changesets. Read the entries as a widget owner would: each says
   what changed and, for the template, what an existing widget has to do.
   A wrong one is fixed in its `.changeset/*.md`: go back to the commit
   before versioning (`git reset --hard <it>`), fix it, version again.
3. **Open the release pull request,** with
   `node scripts/release/notes.mjs version-pr` as its body.
4. **Its release review** (`docs/operations/independent-review.md`, the
   release review), posted and answered. Merge it pinned to the head the
   review read, once it contains `main`'s tip. Then merge nothing else into
   `main` until the maintainer has launched it: `release.yml` runs only at
   `main`'s tip.
5. **Hand it to the maintainer,** with the merge commit on `main`:

   ```bash
   gh workflow run release.yml --ref main -f sha=<the merge commit>
   ```

   They launch it (or press *Run workflow* in the Actions tab, with that
   commit), then approve the `npm` environment of that run.
6. **Verify, once they say it ran:**

   ```bash
   npm view grist-widget-sdk version
   npm view create-grist-widget version
   ```

   The template canary (`.github/workflows/template-canary.yml`) runs after
   the release and must be green.

A security fix skips the wait: steps 1 to 6 as soon as the fix is merged.
