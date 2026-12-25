# 0023. The template is the only starting point; examples/ is retired

- **Status:** accepted (the maintainer, 2026-11-17)
- **Date:** 2026-11-19
- **Amends:** [ADR 0007](./0007-widget-factory.md) (`examples/` is retired,
  not merged into the catalog) and [ADR 0014](./0014-catalog-lists.md) (the
  root `widgets.json`, the examples' manifest, is removed)
- **Amended:** 2026-12-24, the shared components are served as a shadcn
  registry item
- **Amended:** 2026-12-25, the parts a widget is made of are also imported,
  from `grist-widget-sdk/kit`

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
  (`scripts/widgets/registry.mjs`): nothing is embedded in the CLI or listed
  by hand, and the scaffold smoke installs it into a new widget and builds
  it. That is what keeps it from the drift `examples/` had. The template's
  guide makes them the rule for a widget's interface, and has an agent
  report a missing component in an issue, which is how the library learns
  what outside widgets need.
- **A part is imported first, copied to be changed.** `grist-widget-sdk/kit`
  exports the parts most widgets need (`widgets/_shared/kit.ts`), built from
  the files the registry serves. An imported part gets its fixes with the
  package; a copied one is the widget's own. The package depends on what
  these parts import and on nothing else: its build refuses the rest.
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
- The installed components have no version: a widget's copy is the
  catalog's of the day it ran `shadcn add`, and differs from then on. The
  item fits the template and the SDK of the latest npm release, so a site
  publication that changes it follows that release.
