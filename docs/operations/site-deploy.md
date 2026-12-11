# Site deploy

> Read this before touching `scripts/build-site.mjs`, `scripts/site/`,
> `.github/workflows/deploy-apps.yml`, `retry-deploy-pages.yml`,
> `site-headers.yml` or the Cloudflare Pages project. This is the docs
> site's deploy, not a widget's: a widget's deploy is `grist-widget-deploy`
> (`packages/create-grist-widget/src/deploy.mjs`).

## Two origins, on purpose

The site is published at two independent origins, each with a complete
copy: the docs, the catalog widgets and their demo pages. The decision and
its reasons are [ADR 0001](../decisions/0001-two-site-origins.md).

| Origin | Host | `SITE_BASE` |
| --- | --- | --- |
| `https://arthurblanchon.github.io/grist-widget-sdk/` | GitHub Pages | `/grist-widget-sdk/` |
| `https://gristwidgets.com/` | Cloudflare Pages | unset (the domain root) |

- **Neither redirects to the other.** Some company networks allow
  `github.io` and block unknown domains; others do the reverse.
- **`gristwidgets.com` is canonical.** Both builds emit
  `<link rel="canonical">` pointing at it.
- **No `CNAME` is ever written.** A custom domain on the GitHub Pages
  site would make GitHub redirect the `github.io` URL to it, merging the
  two origins into one.
- **Two build runs.** Next bakes the base path into its links and JS
  chunks, so one build cannot serve both a subpath and a domain root.

## The build script

Both origins run `scripts/build-site.mjs`, which assembles `./site`:

| Path | What |
| --- | --- |
| `/` | `apps/www`: the landing page and `/docs/*` |
| `/examples/<id>/latest/`, `/examples/<id>/demo/` | the example widgets were retired (ADR 0023): `/demo/` redirects to `/widgets/`, `/latest/` (embedded in Grist documents) says so and links there |
| `/grist-static/<version>/` | the pinned grist-static, used by the site's and every widget's demo pages |
| `/widgets/<slug>/<version>/`, `/v<major>/`, `/latest/`, `/dev/` | the catalog widgets' released versions, the newest of each major (the install URL), the newest of all, and the source being built (below, ADR 0013) |
| `/widgets/<slug>/` | the widget's page, by `apps/www` from its `SPEC.md`, `package.json` and `CHANGELOG.md`: what it does, its columns, access, install URL and demo. Its channels and versions are the folders beside it, which keep Grist's framing headers; the page itself keeps the docs' (`scripts/site/headers.mjs`) |
| `/widgets/catalog.json`, `/widgets/grist-widgets.json` | from the specs (`scripts/widgets/catalog.mjs`): the beta and stable widgets for agents and tools; and, in Grist's own format for `GRIST_WIDGET_LIST_URL`, with this origin's install URLs and an id per released major ([ADR 0014](../decisions/0014-catalog-lists.md)) |
| `/template-preview/` | the template's own build |
| old URLs | one-line pages that send to where a page moved (`scripts/site/redirects.mjs`) |

```bash
node scripts/build-site.mjs                                # gristwidgets.com
SITE_BASE=/grist-widget-sdk/ node scripts/build-site.mjs   # github.io
```

`SITE_BASE` is the only base setting. The script derives every other base
from it (`WWW_BASE` for Next, each example's Vite `base`, the grist-static
path of the demo pages), so they cannot disagree.

`SITE_TARGET` says what the build serves (`scripts/site/targets.mjs`,
[ADR 0031](../decisions/0031-publication.md)):
- **`production`**: what a publication releases. Only the versions
  `widgets-dist` holds; a version the tree declares that the branch lacks
  fails the build, which never makes one: a publication passes
  `WIDGETS_DIST_DIR`, a copy of the branch with the versions it adds. No widget is built from source:
  each `/widgets/<slug>/dev/` is a one-line page linking to dev
  (`DEV_URL`, by default `https://dev.gristwidgets.com`), with no redirect,
  so a document that installed a `/dev/` URL never moves onto dev's code
  by itself, and to the widget's page.
- **`dev`**: what `main` builds, on its own origin. Every widget built from
  source at `/dev/`, a version not released yet served from that build;
  it never waits for a release, and its `_headers` add
  `X-Robots-Tag: noindex`.
- Both fail when `widgets-dist` can't be fetched (`WIDGETS_DIST=none`
  skips it on purpose), rather than serve every released version as
  missing.
- **unset**: the deploy described below, until the publication (ADR 0031,
  part 3) replaces it.

```bash
SITE_TARGET=production node scripts/build-site.mjs   # what a publication serves
SITE_TARGET=dev node scripts/build-site.mjs          # dev.gristwidgets.com
```

It also writes:
- **`.nojekyll`**, without which GitHub Pages drops `_next/`.
- **`_headers`**, the response headers Cloudflare Pages sends; GitHub
  Pages ignores the file. They come from `scripts/site/headers.mjs`:
  - **everywhere:** HSTS, `nosniff`, and a `strict-origin-when-cross-origin`
    referrer policy;
  - **docs pages:** framed by the site only, and no camera, microphone or
    location;
  - **`/examples/*` (the retired examples' pages) and
    `/template-preview/*`:** without those two, since Grist documents
    embed them;
  - **`/grist-static/*`:** readable cross-origin.

  `.github/workflows/site-headers.yml` checks what gristwidgets.com
  actually serves (`scripts/site/check-headers.mjs`), after each deploy and
  weekly.

**Routing files come from this script only**
([ADR 0028](../decisions/0028-continuous-delivery.md), decision 2). A
`_headers`, `_redirects`, `_routes.json` or `_worker.js` decides what every
path of the origin answers, the released widgets' included, and so does a
`functions/` directory at the repository's root on Cloudflare Pages. The
build fails when the repository has a `functions/`, or when any of these is
in what the docs, the widgets, grist-static or the template preview built,
at any depth (`scripts/site/routing.mjs`); it then writes `_headers` itself.

### grist-static

The site serves one pinned grist-static version. The build downloads its
npm tarball, checks it against the integrity pinned in
`scripts/site/grist-static.mjs`, and copies `dist/` without source maps
(about 90 MB, 1,500 files). It is not a workspace dependency: at 188 MB it
would weigh on every install. A new version is a change to
`GRIST_STATIC_VERSION` and a new line in `GRIST_STATIC_INTEGRITY`.

## Catalog widgets: releases

A catalog widget (`widgets/<slug>/`) is released by raising the `version` in
its `package.json`, in a pull request merged after its release review (by
an agent once the maintainer has said that `widgets-dist` requires their
review, on their go until then); the maintainer's approval of the `widgets-dist` environment is the
release ([ADR 0031](../decisions/0031-publication.md), `AGENTS.md`'s "Who
merges what").
Then:

1. **On the push to main,** the `release-build` job of `deploy-apps.yml`
   builds each declared version that the `widgets-dist` branch doesn't have
   (`scripts/widgets/release.mjs`) into `widgets-dist/<slug>/<version>/`,
   with a `release.json` and the widget's `CHANGELOG.md` (from each widget's
   next version: the versions released before it stay as they were). It
   refuses a version whose changelog has no entry for it.
   - It builds with a read-only token and no secret, and hands on what it
     added as an archive, with its sha256 and the `widgets-dist` commit it
     started from.
   - The `release-widgets` job holds the write token, installs nothing and
     runs no code of the repository's but `scripts/widgets/release-check.mjs`
     (Node's built-ins only), from the commit
     ([ADR 0028](../decisions/0028-continuous-delivery.md), decision 2). It
     checks the digest, then that the archive holds only:
     - regular files, no dotfile and no routing file;
     - under `<slug>/<x.y.z>/`, where `x.y.z` is the version the commit's
       `widgets/<slug>/package.json` declares and the branch doesn't have
       (no `index.html` there), with an `index.html` and a `release.json`
       naming that slug, version and commit;
     - or the `demo/demo.grist` and `demo.json` of a widget whose version
       the archive releases: a demo travels with its widget's release,
       never alone.
       Nothing else ties a demo to the commit yet: the release's build code
       makes it. ADR 0029's step 3 (checked as built, shipped as checked)
       closes it.

     Both jobs run on `main` only: a dispatch from another branch releases
     nothing. `release-widgets` runs only when the build archived a new
     version, so a push that releases nothing never asks for the
     `widgets-dist` environment's approval, and the site deploys without
     it.
     - **Approve only the run of a release's own merge commit.** The
       summary line, `Released: … Demos: …`, is the build's own claim,
       written by code the run installed; `release-check` then accepts
       only the versions that commit declares and `widgets-dist` lacks,
       and their demos.
     - **A run to reject** (another commit's run that would build a pending
       release from its own tree; `release-check` refuses it anyway when
       what the release is built from changed since its merge) comes back
       at once:
       `retry-deploy-pages.yml` re-runs a failed or cancelled run once, so
       reject it twice. Until it is rejected, the GitHub Pages deploy waits
       behind it (the workflow's `pages` concurrency group). Meanwhile a
       newer push cancels the run already pending, which the retry then
       runs again, so the latest pending run and each retried one can ask
       too. A rejected run skips that commit's GitHub Pages deploy: re-run
       the release commit's own run to release and deploy, then **Re-run
       all jobs** of the newest `main` run for GitHub Pages to serve the
       newest tree: its `release-build` runs again, finds nothing left to
       release, and asks nothing. "Re-run failed jobs" (and the automatic
       retry) would keep the outputs it built from its own tree and ask
       again, for a release that then fails on `widgets-dist` having moved:
       reject that request. `AGENTS.md`'s rule, nothing merged
       after a release's merge until it is released, keeps this rare.
       When the release commit's run can no longer be re-run (GitHub
       keeps a run re-runnable for 30 days), revert the version or raise
       it again in a new release pull request: until then every later
       run stops at `release-check`, and GitHub Pages keeps the last
       deploy.
     - **The control is who the environment lists as its reviewer:** the
       maintainer alone. Agents never approve, reject or cancel a
       `widgets-dist` deployment, whatever account they act through.
     - **"Prevent self-review" is a guard against accidents only,** not a
       second person: GitHub doesn't let the account that started a run
       approve it, and a re-run counts as started by whoever re-ran it,
       but a run cancelled and retried by `retry-deploy-pages.yml` comes
       back as `github-actions[bot]`'s, which any reviewer may approve.
       With it, a release's merge and any re-run of its run come from the
       agents' identity, never the maintainer's account. A run no one can
       approve holds the `pages` group: the maintainer cancels it. The
       retry runs it again once, so it asks again: the maintainer approves
       that one, or cancels or rejects it again.
     - This is the behaviour until ADR 0029's step 3 moves the release out
       of the deploy's chain, as ADR 0027's decision 5 describes.
     - A demo made out of date by a change without a release (a widget's
       title, required access, columns or demo data, or the demo format:
       what `demos.mjs`'s hash covers) is made again at the widget's next
       release. The daily "Unreleased widget changes" run lists such a
       widget, so a release is raised for it. A change to
       the demo page's contract (`DEMO_URL_PLACEHOLDER`, or how
       `demo-page.mjs` patches a document) breaks the demo pages of every
       widget not released since: it needs every widget released with it.
       `scripts/widgets/demos.test.mjs` pins that contract, so a change to
       it also changes a script's test: a warning, which its review reads.
     - Taking down a public demo (real data or a key found in it) needs
       that widget's release, or the maintainer's direct push to
       `widgets-dist`: a fix merged without a release leaves the served
       demo document as it is. Either needs the go, as any security fix
       does.

     It adds them and pushes, and fails if the branch moved since the build
     read it: run the workflow again. It pushes with `widgets-dist`'s
     deploy key, which only its environment holds, for `main` alone: once
     the maintainer has applied its ruleset, nothing else can push
     `widgets-dist` ([guardrails.md](./guardrails.md)).
   - `widgets-dist` must exist: the release fails without it. Recreate it
     from its history rather than empty, since a version is never rebuilt.
2. **A version is never rebuilt or replaced.** A change merged without a
   new version publishes no version, and changes no served demo document
   (below).
3. **Both origins serve them.** `build-site.mjs` copies the branch to
   `/widgets/<slug>/<version>/`, the newest version of each major to
   `/widgets/<slug>/v<major>/` and the newest of all to
   `/widgets/<slug>/latest/`. It also builds each widget from the source it
   has to `/widgets/<slug>/dev/`: on `main`, what is merged but not released,
   to check in a real Grist before the release
   ([ADR 0013](../decisions/0013-widget-channels.md)).
   - The GitHub Pages build runs after the release job when there is one
     to run, on a copy of the branch (`WIDGETS_DIST_DIR`).
   - Cloudflare's build of main downloads the branch and waits, up to ten
     minutes, for the versions main declares. It fails rather than serve
     an unreleased version, so the previous deployment stays in place.
     With a required reviewer on `widgets-dist`, approve a release soon
     after its request appears (Cloudflare stops waiting about ten minutes
     after its build of the push starts, while the release job's build
     and demos run first), or retry Cloudflare's build of `main` once
     `widgets-dist` is pushed: nothing rebuilds gristwidgets.com before the
     next push to `main` otherwise, and any push merged before the approval
     fails there the same way.
   - **Any other build** (a pull request's preview, a local run) serves a
     version that isn't released yet from its `/dev/` build, as a preview.
     `WIDGETS_DIST=none` skips the download offline.
4. **A demo page per widget** at `/widgets/<slug>/demo/`: the release job
   also makes the demo document of each widget it releases in a real Grist
   (Docker, `scripts/widgets/demos.mjs`) into `widgets-dist/<slug>/demo/`, once,
   and again at a later release when its title, access, columns, demo data
   or the demo format changed. The page shows it in
   grist-static, on the widget's newest major channel (`/v<major>/`,
   ADR 0013).
5. **The install URL** is the major channel,
   `https://gristwidgets.com/widgets/<slug>/v<major>/`
   ([ADR 0009](../decisions/0009-install-urls.md),
   [ADR 0013](../decisions/0013-widget-channels.md)). A pinned
   `/<version>/` never changes; `/latest/` stays for the URLs already
   pasted.

The size and file budget (`scripts/site/budget.mjs`) runs at the end of
every build. It warns at 60 % of GitHub Pages' 1 GB or of Cloudflare's
20,000 files, and fails past either.

## The GitHub Pages origin

`.github/workflows/deploy-apps.yml` runs the script with
`SITE_BASE=/<repo>/` on every push to `main` that touches `apps/www/**`,
`packages/core/**`, `widgets/**` or `scripts/**`, and on demand. It
publishes with `actions/upload-pages-artifact` and `actions/deploy-pages`.

The repository's settings must stay as they are:
- Settings → Pages → Source is **GitHub Actions**;
- the custom domain field is **empty**.

`concurrency: { group: "pages", cancel-in-progress: false }` keeps one
deployment in flight at a time.

`deploy-pages` sometimes stalls on GitHub's side and is cancelled. The
deploy step has a 15-minute timeout, and `.github/workflows/retry-deploy-pages.yml`
re-runs the failed jobs once, reusing the uploaded artefact. A second
failure is left for a person.

## The Cloudflare Pages origin

A Pages project on this repository serves `gristwidgets.com`:
- **build command:** `pnpm install --frozen-lockfile && node scripts/build-site.mjs`;
- **output directory:** `site`;
- **no `SITE_BASE`.**

It also builds every pull request. That build is both a preview and a
second, independent run of the site build.

Common errors:
- **"No projects matched the filters":** a `--filter` value doesn't match
  a `package.json` name.
- **"Output directory … not found":** the root directory and the output
  path repeat each other.
- **"Cannot find module 'grist-widget-sdk'":** build the SDK first in the
  same command.
- **"No Wrangler configuration file found":** expected for a static
  site.

The origins deploy on separate triggers, so one can lag the other by a few
minutes. Neither depends on the other, so a failed deploy leaves the
previous good build in place.

## The base-path trap

It has been shipped wrong both ways:
- **Too little prefix:** on github.io every asset 404s, and the page is
  white.
- **Too much prefix:** on gristwidgets.com, assets point at
  `/grist-widget-sdk/_next/…` and links leave the domain.

Serving `out/` locally catches neither, because localhost is a domain
root. Check the built output instead:

```bash
node scripts/build-site.mjs
grep -o 'href="[^"]*_next[^"]*"' site/index.html | head -2
# expect /_next/…; a /grist-widget-sdk/ prefix here is the bug

SITE_BASE=/grist-widget-sdk/ node scripts/build-site.mjs
grep -o 'href="[^"]*_next[^"]*"' site/index.html | head -2
# expect /grist-widget-sdk/_next/…; a bare /_next/ here is the bug
```

## Before changing deploy settings

- Workspace names still match the commands.
- The hosts' output paths still match the build's output.
- Nothing refers to a removed directory.
- After a base-path or domain change, check the built output's asset
  prefixes (above) before merging.

## History

The site once deployed from three workflows pushing to one `gh-pages`
branch, which queued GitHub's own Pages deployments behind each other.
`apps/docs` (VitePress) and `apps/web` (a Vite landing page) were replaced
by `apps/www`. A `/template/` showcase on this repository's Pages was
removed: the template's only live copy is
[`grist-widget-template`](https://github.com/ArthurBlanchon/grist-widget-template),
kept by `template-canary.yml` ([releasing](./releasing.md)).
