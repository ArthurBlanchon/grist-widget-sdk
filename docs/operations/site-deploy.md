# Site deploy

> Read this before a publication, or before touching `scripts/build-site.mjs`,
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

`scripts/build-site.mjs` assembles `./site`: `apps/www`, each widget's newest
version (`/widgets/<slug>/v0/`, `/<version>/`, `/latest/`, `/dev/`, `/demo/`)
and the catalog's lists
([ADR 0038](../decisions/0038-one-number-one-address.md)), the pinned grist-static
(`scripts/site/grist-static.mjs`), `/template-preview/` and redirects.

- **`SITE_BASE`** is the only base setting; every other is derived from
  it. Next bakes it into its links, so each origin is its own build.
- **`SITE_TARGET`** (`scripts/site/targets.mjs`): `production` serves only
  the versions `widgets-dist` holds, with a one-line `/dev/` page linking
  to dev; `dev` (or unset) builds every widget from source at `/dev/` and
  adds `X-Robots-Tag: noindex`. Both fail when `widgets-dist` can't be
  fetched (`WIDGETS_DIST=none` skips it on purpose).
- **`_headers`** comes from `scripts/site/headers.mjs` only (docs pages
  framed by the site alone, widgets embeddable anywhere); the build fails
  on any other routing file (`scripts/site/routing.mjs`).
  `site-headers.yml` checks what gristwidgets.com serves.
- **The budget** (`scripts/site/budget.mjs`) fails past GitHub Pages' 1 GB
  or Cloudflare's 20,000 files.

The base-path trap: check the built output, not a local server (always a
domain root). `grep -o 'href="[^"]*_next[^"]*"' site/index.html` gives
`/_next/…` for gristwidgets.com, `/grist-widget-sdk/_next/…` for github.io.

## The publication

Nothing reaches the site's users without one
([ADR 0034](../decisions/0034-the-solo-factory.md)).

It is part of every release ([releasing.md](./releasing.md#cutting-a-release)),
launched once the last one ran. `publish.yml` runs:
- **`plan`**: `release.yml`'s checks ([releasing.md](./releasing.md)); a
  commit that doesn't raise the site's version ends green, publishing
  nothing.
- **`build`**, read-only: each new widget version into `widgets-dist`
  (`scripts/widgets/release.mjs`, refused without its changelog entry),
  with its demo document from a real Grist (`scripts/widgets/demos.mjs`);
  then both production sites from that copy, archived with their digests.
- **`brief`**: the approval brief, as in [releasing.md](./releasing.md).
- **`publish`**, holding the deploy key and installing nothing: the
  digests, `scripts/site/publication-check.mjs` (the archive's shape, no
  dev build, the commit raising the site's version) and
  `scripts/widgets/release-check.mjs` (only the versions the commit
  declares, each from the tree its review read); then pushes
  `widgets-dist`, then `site`, never an older site.

A version is never rebuilt. A publication refused is
reverted; one that failed is re-run at the same commit. `widgets-dist`
is recreated from its history if lost, never empty.

**A bad release** is reverted on `main` and followed at once by the next one,
in a public pull request: a widget's address serves the newest version.

## Another host

A clone publishes elsewhere too: `site`'s `docs/` for a host serving
under the repository's name, `root/` for a domain root. The repository
variables `SITE_URL`, an https origin, and `DEV_URL`, https (unset:
ours), set the canonical origin, the catalog's install URLs and
production's `/dev/` pages. A dev host that builds by itself sets
`WWW_CANONICAL_ORIGIN` and `SITE_ALTERNATE_ORIGIN` in its environment.
A host that can't read `_headers` takes the same rules from
`headers.mjs`; `scripts/site/check-headers.mjs <origin>` checks any host.
