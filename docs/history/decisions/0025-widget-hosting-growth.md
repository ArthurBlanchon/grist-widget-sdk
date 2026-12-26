# 0025. Hosting that holds at 100 widgets

- **Status:** superseded by [0038](../../decisions/0038-one-number-one-address.md) (2026-12-26); before that, accepted (2026-12-23; drafted 2026-11-22)
- **Date:** 2026-12-23
- **Amends:** [ADR 0013](./0013-widget-channels.md) (a released version was
  served for good)

## Context

Both origins serve one static tree
([ADR 0001](../../decisions/0001-two-site-origins.md),
[site deploy](../../operations/site-deploy.md)), with every catalog release
ever made. On 2026-12-23, less than six weeks after the first releases, the 207
versions of 16 widgets took 306 MB of a site's 456 MB, against GitHub
Pages' 1 GB and Cloudflare Pages' 20,000 files. The factory would have
stopped releasing within months.

A version kept for good also keeps its faults for good: Document template
before 0.4.0 could send a document's data out, and stayed served beside its
fix.

## Decision

- **The site serves each major's newest version only,** at `/v<major>/`,
  `/<version>/` and, for the newest of all, `/latest/`.
- **An older version's address leads to its major's channel,** compatible by
  definition: a small page sends the frame on, with the parameters Grist
  wrote in the address (`supersededVersionPage`, `scripts/site/redirects.mjs`).
- **`widgets-dist` keeps every release,** never rebuilt: the history, what
  CI compares with, and what an organisation hosts itself to stay on one.
- `/widgets/<slug>/versions.json` lists the versions served.
- The channel gives every fix at the widget's address. A widget saved in a
  document keeps its version until someone installs a newer one.

Not taken:
- **each minor's newest patch kept too** (the draft): 76 versions and
  107 MB instead of 16 and 19 MB, three of Document template's with the
  fault above;
- **identical files stored once,** or **releases in object storage:** more
  mechanism than the size now calls for;
- **grist-static from a CDN** (89 MB, 1,501 files): it now is most of the
  site, and doesn't grow. To look at if the budget warns.

## Consequences

- A document set to `/0.3.1/` moves to `/v0/`'s newest at the publication.
  One that must never change is served from its organisation's own copy.
- The site went from 456 to 168 MB. It grows with the widgets and their
  majors, no longer with each release.
- If a newest version is bad, the site has no older one to point a document
  at: it takes the next publication, or an organisation's own copy. A version
  is served again by building the site with it kept.
