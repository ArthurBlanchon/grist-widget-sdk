# Grist Widgets

[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/ArthurBlanchon/grist-widget-sdk/badge)](https://scorecard.dev/viewer/?uri=github.com/ArthurBlanchon/grist-widget-sdk)
[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/18069/badge)](https://www.bestpractices.dev/projects/18069)

A catalog of widgets tested in a real [Grist](https://www.getgrist.com), that you add to a document by pasting a URL, and the React SDK to build your own.

- **Install a widget:** pick one in [the catalog](https://gristwidgets.com/widgets/) (boards, timelines, maps, charts, forms, documents), try its demo, and paste its URL into a custom widget section of your document. [Install a widget](https://gristwidgets.com/docs/use/) has the steps, and [Self-hosted Grist](https://gristwidgets.com/docs/use/self-hosted/) offers the whole catalog in your own Grist's widget gallery.
- **Build your own:** `npm create grist-widget@latest my-widget` scaffolds a widget with [`grist-widget-sdk`](https://www.npmjs.com/package/grist-widget-sdk), its tests and its deploy to GitHub Pages. [Your first widget](https://gristwidgets.com/docs/quickstart/) walks through it.
- **Ask for a widget, or report a problem:** [open an issue](https://github.com/ArthurBlanchon/grist-widget-sdk/issues/new/choose).

Documentation: **[gristwidgets.com/docs](https://gristwidgets.com/docs/)** (source in `apps/www/content/docs/`).

## What is inside

- `widgets` - the catalog widgets, each with its `SPEC.md`, code and tests; the site serves each one in a real Grist at `/widgets/<slug>/demo/`
- `packages/core` - [`grist-widget-sdk`](https://www.npmjs.com/package/grist-widget-sdk), the SDK on npm
- `packages/create-grist-widget` - [`create-grist-widget`](https://www.npmjs.com/package/create-grist-widget), the CLI on npm that scaffolds, upgrades and releases a widget
- `templates/grist-widget-template-vite` - the template the CLI scaffolds from
- `apps/www` - landing site + documentation (Next.js + fumadocs + shadcn/ui, static export), deployed at the site root

## Develop in this repository

Requirements:

- Node.js 22.22.2+ or 24.15+ (jsdom 31, used by the test suites, requires it)
- pnpm 11+ (provisioned automatically via Corepack)

Install and run from repository root:

```bash
corepack enable
pnpm install
pnpm dev
```

Common commands, from root:

```bash
pnpm dev          # turbo: the SDK in watch mode (docs excluded)
pnpm build
pnpm test
pnpm --filter www dev   # the docs site
pnpm build:www
```

Target specific workspaces:

```bash
pnpm --filter grist-widget-sdk dev
pnpm --filter grist-widget-sdk build
```

## How to use this monorepo

- Make shared/runtime behavior changes in `packages/core`.
- Validate consumer behavior with the emulator tests (`pnpm --filter grist-widget-sdk test`) and in a real Grist (`pnpm e2e:grist <widget dir>`, or a widget's `pnpm demo`).
- Keep documentation aligned in `apps/www/content/docs/`.
- Build out the site in `apps/www` (GitHub Pages only; deliberately has no `grist-widget-sdk` dependency).
- Use the template in `templates/grist-widget-template-vite` for external scaffolding scenarios.
- For deploy details (GitHub Pages, Cloudflare Pages), see [site deploy](./docs/operations/site-deploy.md).

## Working in this repo

Work starts from the maintainer's brief in a conversation; the work left is [GitHub issues](https://github.com/ArthurBlanchon/grist-widget-sdk/issues); ship code, docs, tests and a changeset together. Details: [`AGENTS.md`](./AGENTS.md).

## AI-agent friendly docs

Start at [`AGENTS.md`](./AGENTS.md) — operating contract, commands, path map,
decision tree, anti-patterns, hand-off checklist.

The docs site also publishes machine-readable formats:
[`/llms.txt`](https://gristwidgets.com/llms.txt) (index),
[`/llms-full.txt`](https://gristwidgets.com/llms-full.txt) (full corpus), and
per-page markdown at `/llms.mdx/docs/<path>/content.md`.

## Notes

- Workspaces are managed with `pnpm-workspace.yaml`.
- Task orchestration is handled by `turbo.json`.
- `packages/core` is a library package built with `tsup`.
