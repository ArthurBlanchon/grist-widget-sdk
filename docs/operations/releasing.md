# Releasing `grist-widget-sdk` and `create-grist-widget`

> Read this before an npm release, or before touching
> `.github/workflows/release.yml`, `template-canary.yml`, ci.yml's
> `changeset` job or `.changeset/`. The steps are the `release-train` skill.

Both packages are published from `release.yml` over npm's Trusted
Publishing (OIDC), with no stored token. Their versions are fixed
together (`.changeset/config.json`'s `fixed`): `create-grist-widget` x.y.z
scaffolds with `grist-widget-sdk` x.y.z. Every other workspace package is
private.

## A changeset per change

A pull request that changes what a package ships adds one
(`pnpm changeset`): during `0.x` a breaking change is a minor, anything
else a patch, and a template change says what an existing widget has to
do. ci.yml's `changeset` job fails a pull request touching
`packages/core/src/`, `packages/create-grist-widget/{src,scripts}/` or
`templates/grist-widget-template-vite/` without one. The packages'
`CHANGELOG.md` are generated from them; the root `CHANGELOG.md` is
written by hand.

## Cutting a release

The maintainer launches each release
([ADR 0034](../decisions/0034-the-solo-factory.md)); nothing starts or
waits before they do.

1. **The release pull request,** prepared by the agent when the
   maintainer asks (at once for a security fix):
   `node scripts/release/routine-changeset.mjs --write` when dependency
   updates reached a published package (without `--write`, a dry run),
   then `pnpm run version-packages`, then
   `node scripts/release/notes.mjs version-pr` for its body.
2. **Its release review** ([independent-review.md](./independent-review.md#the-release-review)),
   posted and answered. The agent merges at the commit the review read,
   then gives the maintainer the command with the merge commit, and merges
   nothing else into `main` until it ran: `plan` accepts only `main`'s
   tip.

   ```bash
   gh workflow run release.yml --ref main -f sha=<the merge commit>
   ```

3. **The maintainer launches it** (or *Run workflow* in the Actions tab),
   then approves the `npm` environment of that run.

Widgets install a version once it is a day old: two releases hours
apart would have them install one already replaced.

## What `release.yml` runs

Credentials never meet the code they publish
(`scripts/ci/credential-jobs.test.mjs` holds every workflow to it):

- **`plan`**, read-only: fails unless `vars.MAINTAINER` launched the run,
  from `main`, at its tip; then `scripts/release/release-plan.mjs`: a
  version not on npm, raised by that commit, no changeset pending.
  Nothing to publish: green, a dry run.
- **`publish-build`**, read-only: install, build, `pnpm pack`.
- **`publish`**, with npm's OIDC token, installing nothing: the digest,
  each tarball against the commit, `npm publish --ignore-scripts`, the
  tags, the GitHub Releases with npm's provenance bundle (a warning when
  npm serves none).

A failed run is re-run, never launched again: a re-run publishes only what
npm lacks and adds only the missing tags, releases and assets.
`CHANGESET_PUSH_TOKEN` stays unset: a token with workflow write would be a
second identity able to change what CI runs.

## After a release

`npm view grist-widget-sdk version`, and the Releases page. Then
`template-canary.yml` scaffolds from npm, with no credential, and pushes
the scaffold to
[`grist-widget-template`](https://github.com/ArthurBlanchon/grist-widget-template)
with `TEMPLATE_CANARY_DEPLOY_KEY`, a deploy key of that repository only.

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

The template's `version` stays `0.0.1` (a scaffold's version is its
author's): it is in `.changeset/config.json`'s `ignore`, and
`build-template.mjs` writes `0.0.1` whatever its source says.
