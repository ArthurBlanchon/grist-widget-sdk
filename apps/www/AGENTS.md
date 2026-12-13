# Agent guide: the docs site (`apps/www`)

The landing page and the user documentation, a static Next.js + fumadocs
export, assembled with the catalog widgets by `scripts/build-site.mjs` and
published at two origins ([site deploy](../../docs/operations/site-deploy.md)).
It does not depend on `grist-widget-sdk`'s build, so an SDK change cannot
break its deploy. It reads two committed files: the SDK's reference
(`packages/core/api/reference.json`, written by `api:report`) and the CLI's
help (`packages/create-grist-widget/src/help.mjs`, a plain string).

## Rules for a docs page

The [documentation rewrite plan](../../docs/history/2026-11-14-docs-rewrite-plan.md)
sets them; in short:
- **The current API only.** `defineGristWidget()`, `widget.useGrist()`,
  `mappedRecord`, `updateRecord`/`addRecord`,
  `renderWithGrist(<App />, { widget, rows })`. No deprecated names, no
  migration tables, no "before and after": the changelog keeps history.
- **One kind of page each:** a tutorial, a guide to one task, reference, or
  an explanation, never mixed.
- **Short pages,** about 800 words at most. One that needs more is two.
- **Code is quoted, not pasted.** A `tsx` block is compiled as a test
  (`scripts/extract-doc-snippets.mjs` → `packages/core/tests/docs/`), and
  only a compiled one counts for the API coverage check
  (`scripts/ci/api-coverage.mjs`). A `ts` block is shown, never checked:
  keep it to signatures and shapes. Mark a `tsx` fragment that can't
  compile with `no-check`. For a whole widget, link to its catalog folder
  (`widgets/<slug>/`).
- **Users only.** Maintainer material goes in the repository
  ([`docs/`](../../docs/)), never on the site.
- **The catalog only.** The site shows and links the catalog's widgets,
  never a widget from another repository ([ADR 0034](../../docs/decisions/0034-the-solo-factory.md)).
- **A retired or moved page gets a redirect** in `scripts/site/redirects.mjs`.
- **A behaviour change ships with its page** in the same pull request.

## Commands

| Intent | Command |
| --- | --- |
| Dev server | `pnpm --filter www dev` |
| Build | `pnpm --filter www build` |
| Lint | `pnpm --filter www lint` |
| Type-check | `pnpm --filter www types:check` |
| Old forms (CI fails on them, `--strict`) and page sizes in the docs | `node ../../scripts/site/docs-check.mjs --strict` |

## Path map

| Concept | Path |
| --- | --- |
| Docs content | `content/docs/` |
| Navigation: two paths, Use widgets then Build widgets (get started, guides, reference, concepts), every page listed | `content/docs/meta.json` |
| Next configuration | `next.config.mjs` |
| The site build (both origins) | `../../scripts/build-site.mjs` |
| Redirects for retired pages | `../../scripts/site/redirects.mjs` |
| Response headers | `../../scripts/site/headers.mjs` |
| Docs snippets, compiled as tests | `../../scripts/extract-doc-snippets.mjs` |
