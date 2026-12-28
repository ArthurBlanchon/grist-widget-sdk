# Releases

> Read this before a release, or touching
> `.github/workflows/release.yml`, `template-canary.yml`, ci.yml's
> `changeset` job or `.changeset/`. The steps are the `release` skill.

The site, `grist-widget-sdk`, `create-grist-widget` and every widget share
one number ([ADR 0038](../decisions/0038-one-number-one-address.md),
`.changeset/config.json`'s `fixed`). A release always publishes the site with
the widgets (`publish.yml`, [site-deploy.md](./site-deploy.md#the-publication)).
It goes to npm (`release.yml`) only when the SDK or the CLI changed, both
then: `create-grist-widget` x.y.z scaffolds with `grist-widget-sdk` x.y.z.

## A changeset per change

A pull request that changes what the SDK, the CLI, the template or a widget
ships adds one (`pnpm changeset`), written for its users: `patch`,
or `minor` when the SDK breaks something for a widget's author. A template
change says what an existing widget has to do. A shared fix, a security one
above all, names each widget it reaches: no saved copy is told otherwise.
ci.yml's `changeset` job (`scripts/check-changeset.sh`) asks for it, and for
`create-grist-widget` when what new widgets start with changes; one with
an empty front matter says why nobody would notice.

## Cutting a release

The agent launches, the maintainer approves
([ADR 0034](../decisions/0034-the-solo-factory.md)).

1. **The release pull request,** when the maintainer asks (at once for
   a security fix): `pnpm run version-packages`,
   then `node scripts/release/notes.mjs version-pr` (its body).
2. **Its release review** ([independent-review.md](./independent-review.md#the-release-review)),
   posted and answered. The agent merges at the commit the review read.
3. **Once `main`'s `ci` is green there, the agent launches both,** npm first,
   whatever changed: `release.yml`'s `plan` decides.

   ```bash
   gh workflow run release.yml --ref main -f sha=<the merge commit>
   gh workflow run publish.yml --ref main -f sha=<the merge commit>
   ```

4. **The maintainer approves one run, `publication`;** two, `npm` first, when
   npm lacks a change of the SDK or the CLI (`release.yml` otherwise ends green,
   asking nothing). On the run's page: the approval brief, "Review
   deployments", tick the environment, "Approve and deploy", or "Reject". The
   site documents what npm has.

**A release refused is not reverted:** the correction merges, and the next
release takes the next number. A revert would bring back one that npm may
have. For a bad release once live, revert the change at fault, never the
release's commit, and release again at once.

## Merging meanwhile

Merges go on while a release waits for its launch, at its own commit. That
is refused (`scripts/release/launch.mjs`) only if `main` since:

- changed the workflow, or a script that `launch.mjs` lists;
- for npm, changed what its packages are made of: the run's commit, `main`'s
  tip, is the one built, tagged and named by their provenance;
- for the site, lowered a version.

So the SDK, the template, `widgets/_shared/`, the lockfile and root files
change after npm's launch. A launch refused takes a new release pull request.

## What `release.yml` runs

Credentials never meet the code they publish
(`scripts/ci/credential-jobs.test.mjs` holds every workflow to it):

- **`plan`**, read-only: who launched it, at which commit, `main`'s `ci`
  there; then an SDK or CLI change that npm lacks, a version raised by that
  commit, no changeset pending. Nothing for npm: green.
- **`publish-build`**, read-only: install, build, `pnpm pack`.
- **`brief`**, read-only, installing nothing: the approval brief
  (`approval-brief.mjs`), which `publish` waits for (a ⚠ if it fails).
- **`publish`**, with npm's OIDC token, installing nothing: the digest,
  each tarball against the commit, `npm publish --ignore-scripts`, the
  tags, the GitHub Releases with npm's provenance bundle.

A failed run is re-run, never launched again: it adds only what is
missing. `CHANGESET_PUSH_TOKEN` stays unset: a token with workflow write would be a
second identity able to change what CI runs.

## After a release

`template-canary.yml` scaffolds from npm, with no credential, and pushes to
[`grist-widget-template`](https://github.com/ArthurBlanchon/grist-widget-template)
with `TEMPLATE_CANARY_DEPLOY_KEY`, that repository's deploy key.

## Trying an unreleased SDK

```bash
pnpm --filter grist-widget-sdk build
(cd packages/core && pnpm pack --pack-destination /tmp)
pnpm add /tmp/grist-widget-sdk-<version>.tgz   # in the widget, on a throwaway branch
```

Never commit that dependency. There is no pre-release channel.

## A new published package

npm's Trusted Publishing attaches only to a name that exists: publish its
first version by hand (`pnpm publish --access public`, with 2FA), then on
npmjs.com add a Trusted Publisher (this repository,
`.github/workflows/release.yml`, environment `npm`).
