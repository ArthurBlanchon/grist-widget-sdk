# 0016. A Content Security Policy in every catalog widget's page

- **Status:** accepted
- **Date:** 2026-11-15
- **Amended:** 2026-11-21: scripts from the widget's own files only; each
  build ships a pinned copy of the plugin API (below). 2026-12-21: a widget
  made from the template gets the same build (last point of the decision).
  2026-12-23: the shipped copy is minified. 2026-12-26: a widget a document
  can hold gets the same policy there; `grist` is narrowed as the widget
  starts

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
  thus needs nothing from anywhere else, at any path, on any host. The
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
- **The widget narrows `grist` as it starts**
  (`packages/core/src/app/lock-network.tsx`), in `connect-src` alone: a second
  `<meta>` with the address Grist gives with its access token, so the page's
  requests reach the document's Grist and the widget's own site. A browser
  never takes a policy back, and a file must never be lost to it: the widget
  adds it only when that address is the origin of the Grist page around it,
  and one a policy can name.
- **The code and the policy agree:** `check-widgets` requires
  `connect-src grist` from a widget that calls Grist's REST API
  (attachments, `fetchWithAuth`), and CARTO's hosts from one that draws a
  map; and refuses any outside script but the plugin API in the source page.
- **A widget a document can hold has the same policy there, without its own
  files.** Its spec says so (`saved:`), and the build writes `saved.json`
  next to `index.html` (`saved.mjs`): the page in one piece, with the plugin
  API, the CSS, the JavaScript and their licence notices, compressed. In a
  document no file is beside the page, so `'self'` is gone from every
  directive: a widget whose spec adds nothing reaches one server, its own
  site, which it asks for a newer version, once as it opens and when someone
  looks for one; whoever saves the page writes that site in the policy. One
  inline script starts the widget's scripts from `blob:`. The build is
  written in it, so the hash that allows it covers all it runs: HTML that
  gets into the page, a frame of its own included, starts no code but the
  widget's, and only running code can make a `blob:` address.
- **The e2e check fails on any refusal** in the widget's frames, the ones
  that inherit its policy (`srcdoc`, `blob:`) included, at the widget's
  address and, for one a document can hold, from the document.
- **A widget made from the template gets the same build**
  (`create-grist-widget/vite`): the same policy and the same plugin API
  shipped with it, its additions declared in the `csp:` of a `SPEC.md` at
  its root. `check-widgets` is the catalog's; `create-grist-widget check`
  prints a template widget's refusals.

## Consequences

- A widget with `connect-src grist` can still send data to any http(s)
  origin until Grist has answered, and all along where it isn't narrowed: a
  Grist whose API is at another address than its pages, or whose address a
  policy can't name (IPv6, an underscore), and a widget without full access.
  So can one with `grist` in another directive: `img-src grist` still loads a
  picture from anywhere, and its address can carry data.
- A module worker (the map's) takes its policy from its response's
  headers, which the site doesn't send: the worker runs outside the page's
  policy.
- Document template's templates load nothing from the web, so the widget
  adds nothing to the base. A policy covers neither a `preconnect` nor a
  link opened in a new tab: a widget that draws HTML makes such tags inert
  (`page()` in the widget's `template.ts`). Templates that showed images
  from the web lose them, at the same address all the same
  ([ADR 0038](./0038-one-number-one-address.md)): another would leave the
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
