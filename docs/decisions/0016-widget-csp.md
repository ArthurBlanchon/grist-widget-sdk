# 0016. A Content Security Policy in every catalog widget's page

- **Status:** accepted
- **Date:** 2026-11-15
- **Amended:** 2026-11-21: scripts from the widget's own files only; each
  build ships a pinned copy of the plugin API (below). 2026-12-21: a widget
  made from the template gets the same build (last point of the decision).
  2026-12-23: the shipped copy is minified. 2026-12-25: the page without a
  build, and what a policy doesn't stop (last two points of the decision)

## Context

A catalog widget renders a document's data, and some of it (a template, a
diagram, a cell's text) comes from people other than its reader. Lint and
`httpUrl()` keep data out of scripts and URLs; a policy in the page is the
second line, for what they miss. The plan to 0.8.0 (§3) asked for "a CSP in
a `<meta>` written by the build: `script-src 'self'` and Grist's plugin API
host, `connect-src` the hosts the spec declares".

## Decision

- **The build writes the policy** into each widget's page
  (`packages/create-grist-widget/src/csp.mjs`, `vite.mjs` next to it), right after its
  `<meta charset>`, before every script. Builds only: the dev server needs
  its inline scripts. A `<meta>` can't set `frame-ancestors`; the site's
  headers handle framing (`scripts/site/headers.mjs`).
- **The base:** scripts from the widget's own origin only. No inline
  script, no eval.
- **The plugin API ships with the widget.** Each build writes
  `grist-plugin-api-<version>.js` next to its page and points the page's
  script at it (`plugin-api.mjs` and `vite.mjs` there): grist-static's
  `grist-plugin-api.js`, a build without eval, committed in
  `packages/create-grist-widget/src/plugin-api/` with grist-static's licence, so a build
  needs no network. It is pinned by its sha512, checked at every build. It
  is a development build, so the widget ships it minified by Vite, its
  libraries' copyright notices kept; `check-widgets --sizes` checks that
  the shipped file is that one, and leaves it out of the widget's size
  budget. A test checks the committed file against grist-static's npm
  tarball, whose integrity is pinned. The pin is the catalog's own; the
  demo pages' grist-static version can move without it. A released version
  thus needs nothing from anywhere else, at any path, on any host (ADR 0013). The
  source `index.html` keeps `https://docs.getgrist.com/grist-plugin-api.js`
  once, for `pnpm dev`, which has no policy; `check-widgets` and the build
  fail without it.
- **A spec adds what its widget needs,** in its front matter's `csp:`, to
  `connect-src`, `img-src`, `font-src`, `style-src`, `frame-src`,
  `media-src` or `object-src`: https hosts, or a scheme. Never to scripts.
- **`grist` stands for the document's own Grist server.** No build knows
  it, so it allows every http(s) origin; it is `connect-src`'s only
  wildcard, and bare `https:` or `http:` are refused there. Adding a host to
  `connect-src` is adding an outbound host (ADR 0012's row: the
  maintainer's go).
- **The code and the policy agree:** `check-widgets` requires
  `connect-src grist` from a widget that calls Grist's REST API
  (attachments, `fetchWithAuth`), and CARTO's hosts from one that draws a
  map; and refuses any outside script but the plugin API in the source page.
- **The e2e check fails on any refusal** in the widget's frames, the ones
  that inherit its policy (`srcdoc`, `blob:`) included.
- **A widget made from the template gets the same build**
  (`create-grist-widget/vite`): the same policy and the same plugin API
  shipped with it, its additions declared in the `csp:` of a `SPEC.md` at
  its root. `check-widgets` is the catalog's; `create-grist-widget check`
  prints a template widget's refusals.
- **The page without a build** (`packages/kit`) gets its policy when it
  opens: `kit.js` adds it before the widget's code runs, and a page can't
  take back a policy it was given. Scripts come from the kit's folder, and
  from `blob:` for the widget's own code, compiled in the page; no eval.
  Requests and images go to the page's own Grist, whose address is known by
  then, and to no other server. The page names one file,
  `kit.js`, with its hash; `kit.js` holds the hash of every other, and the
  browser refuses one that changed, from Chrome and Edge 133, Safari 18.4
  and Firefox 162 (8 December 2026). An older one still checks `kit.js` and
  Grist's plugin API, and loads the others unchecked.
- **A policy limits mistakes and chatty libraries; it doesn't contain a
  hostile page.** In a built widget as in this one, code can still leave for
  another address (`location.href`) with data in it: no policy forbids it,
  nor does Grist's frame. And Chromium ignores the one written for WebRTC.
  Whoever installs a widget trusts its author.

## Consequences

- A widget with `connect-src grist` can still send data to any http(s)
  origin. The SDK could narrow it at run time (a second, stricter `<meta>`
  naming the origin of its access token), a later improvement.
- A module worker (the map's) takes its policy from its response's
  headers, which the site doesn't send: the worker runs outside the page's
  policy.
- Document template's templates load nothing from the web, so the widget
  adds nothing to the base. A policy covers neither a `preconnect` nor a
  link opened in a new tab: a widget that draws HTML makes such tags inert
  (`page()` in the widget's `template.ts`). Templates that showed images
  from the web lose them, in the same major's channel all the same
  ([ADR 0013](./0013-widget-channels.md)): a new major would leave the
  documents already using the widget as they were.
- Amended on 2026-11-21: docs.getgrist.com began serving its plugin API
  as a webpack development build, which runs its modules through `eval`.
  The policy refused it, `window.grist` was never defined, and every
  widget showed "The Grist plugin did not load", in the demos and in real
  Grist. A file the widget doesn't ship can change under it. A copy served
  by the site, at a path that names a grist-static version, would have
  broken every release the day the site moved to the next version: hence a
  copy in each release.
- Each release carries the file, minified: 157 KB (52 KB gzipped). The
  releases made before 2026-12-23 carry it as published, 842 KB (165 KB
  gzipped). Moving to a newer copy changes the pin and releases every
  widget; the real-Grist check runs the shipped file, so it sees the
  change.
- A released version speaks the plugin API of its copy to every later
  Grist, where docs.getgrist.com's file moved with Grist. That holds while
  Grist keeps its plugin protocol compatible, as it means to; the
  real-Grist run against the latest Grist (`real-grist.yml`, launched on
  demand) sees a break,
  and a new copy reaches the widgets in their next release, not the
  versions already out. Newer calls (`reportWidgetErrors`) wait for a copy
  that has them.
- The policy reaches the `/dev/` channels from `main`; each widget carries
  it from its next release.
