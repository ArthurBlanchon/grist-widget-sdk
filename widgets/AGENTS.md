# Agent guide: the catalog widgets (`widgets/`)

Each `widgets/<slug>/` is one widget, a workspace package;
`widgets/_shared/` is what they share
([ADR 0007](../docs/decisions/0007-widget-factory.md)).

## A widget's folder

- **`SPEC.md`**, the source of truth. Front matter: `slug`, `title`,
  `category`, `status` (`draft`, `beta`, `stable`, `retired`), `access`
  (`none`, `read table`, `full`), and when needed `csp:`, `bundle-kb:`
  or `saved:`.
  Sections: Job, Columns (a table: Column, Type, Required, Use), Access,
  Acceptance criteria, Standard criteria, Out of scope, Demo data. The
  catalog page publishes Job, Columns, Access and Network as written;
  maintainer notes go in an Implementation section.
- **`CHANGELOG.md`**: an entry per version, newest first, for its users.
- **`src/app/`**: `App.tsx` (the declaration and `App`), `messages.ts`,
  `demo.ts` (demo data, files in `demo/`), and the tests.
- **`package.json`**: `@grist-widgets/<slug>`, private, MIT.

Start with `pnpm new-widget <slug>`; write `SPEC.md` before code.

## The spec and its proof

- **The spec stays true:** a behaviour change changes `SPEC.md` and its
  tests in the same pull request. A criterion is a list item:
  `- **AC-n** Given …, the widget …`.
- **Every criterion has a proof** ([testing.md](../docs/operations/testing.md)):
  a kept test named `it("AC-n …")` or `it("AC-1, AC-3 …")`, using
  `renderWithGrist(<App />, { widget, rows })`; or, in the criterion's
  item, `(no test: <why>; proof: <where>)`.
- **Standard criteria** ([ADR 0018](../docs/decisions/0018-standard-criteria.md)):
  `AC-volume`, whose test calls `expectVolume(<App />, widget, demo)`;
  `AC-keyboard`, `AC-narrow` and `AC-readonly`, proved by the real-Grist
  check. An element per distinct value is capped or paged.
- **No `TODO` placeholder** once `status` is `beta` or `stable`.

## Code rules

- **UI from `@shared/ui/*` and `@shared/grist/*` only.** A missing
  component goes in `_shared/` (`pnpm dlx shadcn add <name>`, there).
- **No colour, pixel size or arbitrary Tailwind value** outside tests and
  `demo.ts`: the theme (`@shared/theme.css`) holds them.
- **English and French** through `useMessages(messages)`.
- **The lowest access that works;** `full` only to write, said why.
- **Data is never HTML:** no `dangerouslySetInnerHTML`, `eval` or
  `srcDoc`; links from data go through `httpUrl()`.
- **The CSP** ([ADR 0016](../docs/decisions/0016-widget-csp.md)) is
  written by the build: scripts from the widget's files only. Other
  sources go in `csp:` (`connect-src`, `img-src`, `font-src`, `style-src`,
  `frame-src`, `media-src`, `object-src`), never scripts; `grist` (the
  document's server: any http(s) origin, `connect-src`'s only wildcard) is
  needed for attachments and `fetchWithAuth`; each `connect-src` source is
  an outbound data flow.
- **`requiredLinking`** only when the widget can't work unlinked.
- **`reportUrl: reportUrl()`** in the declaration
  ([ADR 0019](../docs/decisions/0019-report-a-problem.md)).
- **No API key in options** ([ADR 0010](../docs/decisions/0010-api-keys.md));
  demo data is invented.
- **Dependencies:** `catalog:` versions, or the widget's own
  `package.json` when only it needs one; licences on the allow list
  ([ADR 0015](../docs/decisions/0015-widget-licences.md)).
- **Size:** `bundle-kb` (130 KB gzipped by default); draw an SVG as a
  component, never a file.

## Checking

`pnpm check:widgets` (`--sizes` after a build), `pnpm typecheck:widgets`,
`pnpm lint` and `pnpm test:widgets` (one run) enforce most.
In a real Grist: `pnpm e2e:grist widgets/<slug> --build --axe --themes --standard`.
On `main`, CI compares each widget with its last release: when pixels
changed, open `<slug>-diff.png`; fix it before release unless intended.
Previews: `pnpm preview <slug> [--target local|static|claude-artifact]`, `pnpm preview:shots` (`scripts/preview/README.md`).

## Versions

A merge raises no version (a new widget starts at `0.1.0`):
`release-widgets` prepares a release on the maintainer's brief. Semver from the person's side: a fix is a patch, a new
option or behaviour a minor, anything that breaks a document using it (a
column removed, renamed or retyped, access raised) a major; in doubt, a
major. A release adds `## x.y.z (date)` on
top of `CHANGELOG.md` and raises the site's version
([site-deploy.md](../docs/operations/site-deploy.md)). A version is never
rebuilt; each major's newest is served, at `/widgets/<slug>/v<major>/`
(the install URL) and `/<version>/` ([ADR 0013](../docs/decisions/0013-widget-channels.md)).

Sensitive (`AGENTS.md`, "Who merges what"), among others: a change to
`csp:` or to the build (below), a test removed or a skip added.

## Commands

From the repository root.

| Intent | Command |
| --- | --- |
| Check specs, criteria and design rules | `node scripts/widgets/check-widgets.mjs` |
| Test one widget (or typecheck, lint, build) | `pnpm --filter @grist-widgets/kanban-board test` |

## Path map

| Concept | Path |
| --- | --- |
| Shared components, theme, translations | `_shared/ui/`, `_shared/grist/`, `_shared/theme.css`, `_shared/i18n.ts` |
| The build and its CSP | `../packages/create-grist-widget/src/vite.mjs`, `../packages/create-grist-widget/src/csp.mjs`; `_shared/vite.ts` |
| The real-Grist check | `../scripts/real-grist/e2e-grist.mjs` |
