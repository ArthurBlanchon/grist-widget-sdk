# Site deploy

> Read this before touching `scripts/build-site.mjs`, `scripts/site/`,
> `.github/workflows/publish.yml`, `site-headers.yml` or the Cloudflare
> Pages projects. This is the docs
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
node scripts/build-site.mjs                                # a domain root (a dev build: SITE_TARGET below)
SITE_BASE=/grist-widget-sdk/ node scripts/build-site.mjs   # github.io's subpath
```

`SITE_BASE` is the only base setting. The script derives every other base
from it (`WWW_BASE` for Next, each example's Vite `base`, the grist-static
path of the demo pages), so they cannot disagree.

`SITE_TARGET` says what the build serves (`scripts/site/targets.mjs`,
[ADR 0031](../history/decisions/0031-publication.md)):
- **`production`**: what a publication releases. Only the versions
  `widgets-dist` holds; a version the tree declares that the branch lacks
  fails the build, which never makes one: a publication passes
  `WIDGETS_DIST_DIR`, a copy of the branch with the versions it adds. No widget is built from source:
  each `/widgets/<slug>/dev/` is a one-line page linking to dev
  (`DEV_URL`, by default `https://dev.gristwidgets.com`), with no redirect,
  so a document that installed a `/dev/` URL never moves onto dev's code
  by itself, and to the widget's page.
- **`dev`**, or unset: what `main` builds, on its own origin, and any
  other build (a preview, a local run). Every widget built from
  source at `/dev/`, a version not released yet served from that build;
  it never waits for a release, and its `_headers` add
  `X-Robots-Tag: noindex`.
- Both fail when `widgets-dist` can't be fetched or doesn't exist
  (`WIDGETS_DIST=none` skips it on purpose), rather than serve every
  released version as missing.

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
  actually serves (`scripts/site/check-headers.mjs`), after each
  publication, and on demand.

**Routing files come from this script only**
([ADR 0028](../history/decisions/0028-continuous-delivery.md), decision 2). A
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

## The publication

Nothing reaches the people using the site without a publication the
maintainer launches and approves ([ADR 0031](../history/decisions/0031-publication.md),
[ADR 0034](../decisions/0034-the-solo-factory.md)). A publication starts
with the pull request that raises the site's
version (`apps/www/package.json`, private) and the versions of the
catalog widgets it releases, each with its changelog entry. It gets its
release review (`independent-review.md`), and merges as `AGENTS.md`'s
release row says. The agent then gives the maintainer the command, with
the merge commit on `main`:

```bash
gh workflow run publish.yml --ref main -f sha=<the merge commit>
```

(or *Run workflow* in the Actions tab). No run starts before they launch
it, and **the agent merges nothing else into `main` until they have**:
`plan` accepts only `main`'s tip, because a dispatched run runs the
workflow file as `main`'s tip has it. If something merged in between, the
publication needs a new pull request raising the site's version again. A
re-run of the run, later, keeps its own commit.
`publish.yml` then runs:

1. **`plan`** fails in seconds unless `vars.MAINTAINER` launched the run
   (and any re-run), from `main`, at `main`'s tip. Then it reads
   whether that commit raises the site's version. One that doesn't ends
   green with a warning, publishing nothing, and never names the
   `publication` environment.
2. **`build`**, with a read-only token and no secret, from that commit:
   - each widget version the commit declares and `widgets-dist` lacks
     (`scripts/widgets/release.mjs`), into `widgets-dist/<slug>/<version>/`,
     with a `release.json` and the widget's `CHANGELOG.md`. It refuses a
     version whose changelog has no entry for it. The demo document of each
     widget it releases (`scripts/widgets/demos.mjs`, a real Grist in
     Docker) goes into `widgets-dist/<slug>/demo/`;
   - the production site twice (`SITE_TARGET=production`, from that copy
     of `widgets-dist` with the new versions): github.io's
     (`SITE_BASE=/<repo>/`) into `docs/`, gristwidgets.com's into `root/`;
   - each as an archive with its sha256, and the `widgets-dist` commit it
     started from.
3. **`publish`**, in the `publication` environment, whose only reviewer is
   the maintainer and which only `main` may use. It holds the deploy key
   (`SITE_DEPLOY_KEY`), installs nothing and runs no code of the
   repository's but the checks, from the commit (Node's built-ins only,
   [ADR 0028](../history/decisions/0028-continuous-delivery.md), decision 2):
   - the digests;
   - `scripts/site/publication-check.mjs`: the site archive holds `docs/`
     and `root/` only, regular files and directories, an `index.html` in
     each, no routing file but each folder's own `_headers`, and the
     commit is the one that raises the site's version on `main`'s
     first-parent line, or holds the same tree;
   - `scripts/widgets/release-check.mjs`: the widget archive holds only the
     versions the commit declares and `widgets-dist` lacks, each built from
     the tree its review read, and their demos.

   It then pushes `widgets-dist`, then `site`, each failing if the branch
   moved since the run read it: run the workflow again. It refuses a site
   version older than the one `site` holds: a launch at an older
   publication's commit would roll the site back.

- **Launch and approve only a run at a publication's own merge commit,**
  after reading its release review. The summary's lines (`Released: …`,
  `Publishing the site …`) are the build's own claim; the checks above
  accept only what that commit declares.
- **The control is who the environment lists as its reviewer:** the
  maintainer alone. Agents never launch the workflow, and never approve,
  reject or cancel a deployment, whatever account they act through; a hook
  in `.claude/settings.json` refuses the calls that would, by mistake.
  "Prevent self-review" is off: the maintainer approves the run they
  launched ([maintainer-setup.md](./maintainer-setup.md)).
- **A publication refused** is reverted. One that failed is launched
  again at the same commit: `publication-check` refuses the site's version
  from any other tree.
- `widgets-dist` must exist: recreate it from its history rather than
  empty, since a version is never rebuilt. `site` is created by the first
  publication.

A widget's version raised without the site's isn't released: no run
starts, and the next publication's `release-check` refuses it once what
it is built from has changed since it was declared. Raise widget
versions in the publication pull request.

Then:

1. **A version is never rebuilt or replaced.** A change merged without a
   new version publishes no version, and changes no served demo document.
2. **Both origins serve the released versions.** The production build
   copies `widgets-dist` to `/widgets/<slug>/<version>/`, the newest version
   of each major to `/widgets/<slug>/v<major>/` and the newest of all to
   `/widgets/<slug>/latest/`. Its `/widgets/<slug>/dev/` is a one-line page
   linking to dev ([ADR 0013](../decisions/0013-widget-channels.md), ADR
   0031, decision 2).
3. **A demo page per widget** at `/widgets/<slug>/demo/`, the demo document
   in grist-static, on the widget's newest major channel. It is made once,
   and again at a later release when its title, access, columns, demo data
   or the demo format changed. A change to the demo page's contract
   (`DEMO_URL_PLACEHOLDER`, or how `demo-page.mjs` patches a document)
   breaks the demo pages of every widget not released since: release every
   widget with it (`scripts/widgets/demos.test.mjs` pins it). Taking down a
   public demo (real data or a key found in it) needs that widget's
   release, or the maintainer's direct push to `widgets-dist`.
4. **The install URL** is the major channel,
   `https://gristwidgets.com/widgets/<slug>/v<major>/`
   ([ADR 0009](../decisions/0009-install-urls.md)). A pinned `/<version>/`
   never changes; `/latest/` stays for the URLs already pasted.

The size and file budget (`scripts/site/budget.mjs`) runs at the end of
every build. It warns at 60 % of GitHub Pages' 1 GB or of Cloudflare's
20,000 files, and fails past either.

## Dev

`main` is dev, on an origin of its own: a second Cloudflare Pages project
on this repository serves `dev.gristwidgets.com`
([ADR 0031](../history/decisions/0031-publication.md), decision 2):
- **production branch:** `main`;
- **build command:** `pnpm install --frozen-lockfile && SITE_TARGET=dev node scripts/build-site.mjs`;
- **output directory:** `site`.

It builds each push to `main` with no approval, and every pull request as
a preview: the whole site, each widget built from source at `/dev/`, a
version not released yet served from that build, nothing indexed. Dev is
for trying, on throwaway data, never installed in a document with real
data. github.io has no dev: a path under `arthurblanchon.github.io` would
share the origin of every Pages site of the account.

## The GitHub Pages origin

GitHub Pages serves the `site` branch's `docs/` folder as it is:
- Settings → Pages → Source is **Deploy from a branch**, branch `site`,
  folder `/docs`;
- the custom domain field is **empty**.

## The Cloudflare Pages origin

The production Cloudflare Pages project serves `gristwidgets.com` from the
`site` branch as it is:
- **production branch:** `site`;
- **build command:** none;
- **output directory:** `root`.

It builds no pull request: previews are dev's. A publication reaches both
origins with one push; each host takes it on its own, so one can lag the
other by a few minutes, and a failure leaves the previous publication in
place.

Common errors of a build (dev's, or a local one):
- **"No projects matched the filters":** a `--filter` value doesn't match
  a `package.json` name.
- **"Output directory … not found":** the root directory and the output
  path repeat each other.
- **"Cannot find module 'grist-widget-sdk'":** build the SDK first in the
  same command.
- **"No Wrangler configuration file found":** expected for a static
  site.

## Another host

A clone of this repository publishes the same way elsewhere
([ADR 0031](../history/decisions/0031-publication.md), decision 5). A publication's
output is static files in the `site` branch: `docs/` for a host serving
under the repository's name (GitHub Pages), `root/` for a domain root.
Any host that serves a branch's folder, or a server or bucket that syncs
from it, can take it.

**The URLs are repository variables** (Settings → Secrets and variables →
Actions → Variables). Unset, they are this repository's own:

| Variable | Unset | Read by |
| --- | --- | --- |
| `SITE_URL` | `https://gristwidgets.com` | `publish.yml` (the canonical origin and the catalog's install URLs, `scripts/widgets/catalog.mjs`), `site-headers.yml` (the origin it checks) |
| `DEV_URL` | `https://dev.gristwidgets.com` | `publish.yml` (production's one-line `/dev/` pages, `scripts/site/targets.mjs`) |

The catalog's second install URL is the GitHub Pages copy,
`https://<owner>.github.io/<repository>`, from the repository's own name.
The SDK's and the CLI's links to the docs stay on gristwidgets.com. Dev is
whatever builds `main` with `SITE_TARGET=dev` on an origin of its own,
never the released widgets' origin. A dev host that builds on its own
(Cloudflare here) doesn't get the repository's variables: its build
environment sets `WWW_CANONICAL_ORIGIN` to the production URL and
`SITE_ALTERNATE_ORIGIN` to the GitHub Pages copy, or its catalog shows
this repository's install URLs.

**The headers** are written as `root/_headers` (`scripts/site/headers.mjs`),
which Cloudflare Pages and Netlify read as they are. Another host takes the
same rules (`headers.mjs`):
- every response: the hardening in `COMMON_HEADERS`;
- every path except `EMBEDDABLE_PATHS`: the docs-only headers,
  `frame-ancestors 'self'`, `X-Frame-Options: SAMEORIGIN` and the
  `Permissions-Policy`. The exempt paths are a catalog widget's folders,
  `/template-preview/`, `/examples/` and `/grist-static/`: any origin
  must be able to frame or load them, or no Grist document can embed a
  widget. `_headers` sets the docs-only headers on `/*` and removes them
  (`! Name`) on those paths; a host that can't remove a header sets them
  only where they apply;
- `/grist-static/*`: `Access-Control-Allow-Origin: *`;
- on dev, `X-Robots-Tag: noindex` on every response.

For Vercel, which can't remove a header an earlier entry set, the
docs-only entry of `headers` in `vercel.json` takes a `source` that leaves
the exempt paths out, such as
`/((?!widgets/[^/]+/[^/]+/|examples/|template-preview/|grist-static/).*)`,
and `/grist-static/(.*)` gets an entry of its own with the CORS header.
For nginx, an `add_header … always;` per header in the matching
`location`, repeated in a nested `location` (nginx doesn't inherit
`add_header` into a block that sets its own). A host that sets no headers
(GitHub Pages, GitLab Pages) serves the site without them: a widget's
policy is in its `index.html` (ADR 0016), so the widgets keep theirs, but
the docs lose their framing rules.
`scripts/site/check-headers.mjs <origin>` checks a host against
the rules, whatever serves them.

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
