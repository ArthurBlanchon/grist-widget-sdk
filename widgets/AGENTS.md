# Agent guide: the catalog widgets (`widgets/`)

Each `widgets/<slug>/` is a workspace package;
`widgets/_shared/` is what they share
([ADR 0007](../docs/decisions/0007-widget-factory.md)).

## A widget's folder

- **`SPEC.md`**, the source of truth. Front matter: `slug`, `title`,
  `category`, `status` (`draft`, `beta`, `stable`, `retired`), `access`
  (`none`, `read table`, `full`), `bundle-kb`, and when needed `csp:`
  or `saved:`.
  Sections: Job, Columns (a table: Column, Type, Required, Use), Access,
  Acceptance criteria, Standard criteria, Out of scope, Demo data. The
  catalog page publishes Job, Columns, Access and Network as written;
  maintainer notes go in an Implementation section.
- **`CHANGELOG.md`**: written by the release, from the changesets.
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
- **No `TODO`** once `status` is `beta` or `stable`.

## Code rules

- **UI from `@shared/ui/*` and `@shared/grist/*` only.** A new widget's page
  is `@shared/grist/frame`; `@shared/frame` is the Gantt's alone.
  A component is missing: `pnpm dlx shadcn add <name>`, in `_shared/`.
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
- **Size:** `bundle-kb`, 10 % over what the page loads (gzipped); draw an SVG as a
  component, never a file.

## Checking

`pnpm check:widgets` (`--sizes` after `node scripts/widgets/build.mjs`), `pnpm typecheck:widgets`,
`pnpm lint` and `pnpm test:widgets` enforce most.
Real Grist: `pnpm e2e:grist widgets/<slug> --build --axe --themes --standard`.
On `main`, CI compares each widget with its last release: when pixels
changed, open `<slug>-diff.png`; fix it unless intended.
Previews: `pnpm preview <slug> [--target local|grist|static|claude-artifact]`, `pnpm preview:shots` (`scripts/preview/README.md`).

## Versions

Every widget has the site's and the SDK's number, raised by a release alone
([ADR 0038](../docs/decisions/0038-one-number-one-address.md)). A change to a
widget or to `_shared/` brings a changeset (`pnpm changeset`): a
`patch` for each widget whose users would notice, in their words, and for
`create-grist-widget` when a component that new widgets start with changes
(CI asks); none, an empty front matter and why.

A widget is served at `/widgets/<slug>/v0/`, its install URL for good: a
change that breaks a document using it (a column removed, renamed or
retyped, access raised) can't go there. Ask first.

Sensitive (`AGENTS.md`), among others: a change to `csp:` or the build, a
test removed or a skip added.

## Commands

From the repository root.

| Intent | Command |
| --- | --- |
| Check specs, criteria and design rules | `node scripts/widgets/check-widgets.mjs` |
| Test one widget (or typecheck, lint, build) | `pnpm --filter @grist-widgets/kanban-board test` |

## Path map

| Concept | Path |
| --- | --- |
| Shared components, frame, theme, translations | `_shared/ui/`, `_shared/grist/`, `_shared/theme.css`, `_shared/i18n.ts` |
| The build and its CSP | `../packages/create-grist-widget/src/vite.mjs`, `../packages/create-grist-widget/src/csp.mjs`; `_shared/vite.ts` |
| The real-Grist check | `../scripts/real-grist/e2e-grist.mjs` |
