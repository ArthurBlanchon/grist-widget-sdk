# 0023. The template is the only starting point; examples/ is retired

- **Status:** accepted (the maintainer, 2026-11-17)
- **Date:** 2026-11-19
- **Amends:** [ADR 0007](./0007-widget-factory.md) (`examples/` is retired,
  not merged into the catalog) and [ADR 0014](../history/decisions/0014-catalog-lists.md) (the
  root `widgets.json`, the examples' manifest, is removed)
- **Amended:** 2026-12-24, the shared components are served as a shadcn
  registry item
- **Amended:** 2026-12-26, the components are not imported from the npm
  package: a kit that did was tried, and withdrawn before any release
- **Amended:** 2026-12-27, the template starts with the components, its page
  drawn by their frame

## Context

`examples/` held 16 example widgets. The CLI embedded them (`list`, `use`,
`create --example`), the site built each one with a demo page, and the docs
included their code. The catalog (`widgets/`) now holds 16 widgets with a
spec, a test per criterion, a run in a real Grist and released versions.
The examples drifted from the current API more than once, and an example
copied by `--example` couldn't be upgraded like the template. The widgets
are mostly built by AI agents, which need one predictable starting point,
and patterns to read rather than copies to prune.

## Decision

- **Every widget starts from the template.** `create-grist-widget list`,
  `use` and `create --example` are retired: they exit with a pointer to the
  catalog.
- **The catalog is where patterns are read.** The template's `AGENTS.md`
  names catalog widgets for common patterns; an agent reads one's spec,
  code and tests and adapts it, never depending on `widgets/_shared/`.
- **The catalog's Grist components are served as source.** A field and a
  cell per column type, the form, the settings and the page frame
  (`widgets/_shared/grist/`) are what every widget would otherwise rewrite.
  The site serves them as one shadcn registry item, `/r/grist.json`, and
  `shadcn add` writes them into a widget, which owns the files from then on.
  The item is generated at each publication from what `grist/` imports
  (`scripts/widgets/registry.mjs`): nothing is listed by hand, and the
  scaffold smoke installs it into a new widget and builds it. That is what
  keeps it from the drift `examples/` had. **The template starts with the
  same files,** written before each build of it and never committed, and its
  page is their `WidgetFrame`: whoever makes a widget writes its heart (a
  board, a chart), and the frame does what every widget has to. The template's
  guide makes them the rule for a widget's interface, and has an agent
  report a missing component in an issue, which is how the library learns
  what outside widgets need.
- **They are copied, not imported from the npm package.** A kit that a
  widget imports, `grist-widget-sdk/kit`, was tried and withdrawn before any
  release: against widgets made with Grist's own guide, it passed 88 checks
  of 92 on what people asked where they passed 90, and 91 % on Grist's
  subtleties where they passed 73 %, which met one of the three conditions
  set beforehand (as many, at least 90 %, and 20 points more).
- **No CLI path copies a catalog widget.** A widget's own code is read and
  adapted: a copy couldn't be upgraded like the template.
- **What examples proved, docs snippets prove now.** Every public runtime
  name of the SDK is used by a catalog widget or by a compiled docs snippet
  (`scripts/ci/api-coverage.mjs`, in CI).
- **Their URLs point to the catalog.** `/examples/<id>/demo/` and the
  Examples page redirect to `/widgets/`. `/examples/<id>/latest/`, the URL a
  Grist document embeds, is a page that says the example was retired and
  links to `/widgets/` in a new tab: a redirect would land, inside Grist's
  frame, on a docs page that refuses to be framed.

## Consequences

- The CLI package is smaller (no examples, ui sources, compose engine or
  manifest), and its smoke test checks the retired commands' pointer.
- A Grist document that still embeds an example's URL shows that page, not
  the widget: the examples were never listed as installable.
- `widgets.json` (the examples' manifest) and its scripts are gone; the
  registry's own `widgets.json` (awesome-grist-widgets) is unchanged.
- The components have no version: a widget's copy is the catalog's of the
  day it was made, or last ran `shadcn add`, and differs from then on. The
  item fits the template and the SDK of the latest npm release, so a site
  publication that changes it follows that release.
