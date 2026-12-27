# Site deploy

> Read this before a publication, or touching `scripts/build-site.mjs`,
> `scripts/site/`, `publish.yml` or `site-headers.yml`.

## Two origins

Two independent origins serve the whole site
([ADR 0001](../decisions/0001-two-site-origins.md));
`gristwidgets.com` is canonical.

| Origin | Host | Serves | `SITE_BASE` |
| --- | --- | --- | --- |
| `https://gristwidgets.com/` | Cloudflare Pages | the `site` branch's `root/` | unset |
| `https://arthurblanchon.github.io/grist-widget-sdk/` | GitHub Pages | the `site` branch's `docs/` | `/grist-widget-sdk/` |
| `https://dev.gristwidgets.com/` | Cloudflare Pages | `main`, built on each push | unset |

## The build

`scripts/build-site.mjs` assembles `./site`: `apps/www`, each widget
(`/widgets/<slug>/v0/`, `/dev/`, `/demo/`), what they share (`/widgets/a/`), a
page opening `/v0/` at each old address (`/<version>/`, `/latest/`), the
catalog's lists ([ADR 0038](../decisions/0038-one-number-one-address.md)), the
pinned grist-static (`scripts/site/grist-static.mjs`), `/template-preview/`
and redirects.

- **`SITE_BASE`** is the only base setting; every other is derived from
  it. Next bakes it into its links, so each origin is its own build.
- **`SITE_TARGET`** (`scripts/site/targets.mjs`): `production` serves only
  the versions `widgets-dist` holds, with a one-line `/dev/` page linking
  to dev; `dev` (or unset) builds every widget from source at `/dev/` and
  adds `X-Robots-Tag: noindex`. Both fail when `widgets-dist` can't be
  fetched (`WIDGETS_DIST=none` skips it).
- **`_headers`** comes from `scripts/site/headers.mjs` only (docs framed by
  the site alone, widgets anywhere); the build fails on any other routing
  file (`scripts/site/routing.mjs`).
  `site-headers.yml` checks what gristwidgets.com serves.
- **The budget** (`scripts/site/budget.mjs`) fails past GitHub Pages' 1 GB
  or Cloudflare's 20,000 files.

The base-path trap: check the built output (a local server is a domain
root). `grep -o 'href="[^"]*_next[^"]*"' site/index.html` gives
`/_next/…` for gristwidgets.com, `/grist-widget-sdk/_next/…` for github.io.

## The publication

Nothing reaches the site's users without one
([ADR 0034](../decisions/0034-the-solo-factory.md)).

`publish.yml`, in every release ([releasing.md](./releasing.md#cutting-a-release)):
- **`plan`**: `release.yml`'s checks ([releasing.md](./releasing.md)); the
  site's version not raised, it ends green.
- **`build`**, read-only: the widgets, in one build, into a copy of
  `widgets-dist` (`scripts/widgets/release.mjs`): each `v0/` replaced, `a/`
  only added to; their demo documents, from a real Grist
  (`scripts/widgets/demos.mjs`); then both production sites from it,
  archived with their digests.
- **`brief`**: the approval brief.
- **`publish`**, holding the deploy key and installing nothing: the
  digests, `scripts/site/publication-check.mjs` (the archive's shape, no
  dev build, version raised) and
  `scripts/widgets/release-check.mjs` (every widget whole, at the site's
  version, no file of `a/` changed); then pushes `widgets-dist`, then
  `site`, never an older site.

A version is never rebuilt: one refused, or bad, is followed by the next.
`widgets-dist` is recreated from its history, never empty.

`publish` failed: "Re-run failed jobs"; `widgets-dist` already pushed: "Re-run
all jobs", and approve again. The same if `grist-widget-prod` fails on the
`site` commit: gristwidgets.com keeps the last one. `gristwidgets-dev` always
fails there.

## Another host

A clone publishes elsewhere too: `site`'s `docs/` for a host serving
under the repository's name, `root/` for a domain root. The repository
variables `SITE_URL`, an https origin, and `DEV_URL`, https (unset:
ours), set the canonical origin, the catalog's install URLs and
production's `/dev/` pages. A dev host that builds by itself sets
`WWW_CANONICAL_ORIGIN` and `SITE_ALTERNATE_ORIGIN` in its environment.
A host that can't read `_headers` takes the same rules from
`headers.mjs`; `scripts/site/check-headers.mjs <origin>` checks any host.
