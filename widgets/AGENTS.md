# Agent guide: the catalog widgets (`widgets/`)

The widget factory's catalog ([ADR 0007](../docs/decisions/0007-widget-factory.md),
[plan](../docs/history/2026-11-14-widget-factory-plan.md),
[first list](../catalog/roadmap.md)). Each `widgets/<slug>/` is one widget,
a private workspace package; `widgets/_shared/` is what they all share.

## A widget's folder

| Path | What |
| --- | --- |
| `CHANGELOG.md` | What changed in each version, for the people using it; newest first, the declared version on top. Each release carries it |
| `SPEC.md` | The source of truth: front matter (`slug`, `title`, `category`, `status`, `access`), then Job, Columns, Access, Acceptance criteria (`**AC-n**`), Out of scope, Demo data. The catalog page publishes Job, Columns, Access and Network as written, for the people using it: notes for maintainers (components, paths, advisories) go in an Implementation section |
| `src/app/App.tsx` | The `widget` declaration (`defineGristWidget`) and the default export `App` |
| `src/app/messages.ts` | Its English and French text (`defineMessages`) |
| `src/app/demo.ts` | Its demo data (`GristWidgetDemo`), from the spec's Demo data: its demo page and the real-Grist check open it. The demo page is public: invented data only, no key in its options |
| `src/app/demo/` | The files its demo's attachments cells name (invented images, PDFs), when it has some |
| `src/app/*.test.tsx` | The tests that clear the keep bar ([testing.md](../docs/operations/testing.md)), each named for the criteria it proves (`it("AC-n …")`); `App.smoke.test.tsx` mounts it as Grist does |
| `src/main.tsx` | `mountGristWidget(entry)` and the shared theme, the same in every widget |
| `package.json` | `@grist-widgets/<slug>`, private, MIT; versions are `catalog:` (`pnpm-workspace.yaml`) |
| `vite.config.ts`, `eslint.config.js`, `tsconfig.json` | One line each onto `widgets/_shared/` |

Start a new widget with `pnpm new-widget <slug>`, then write its `SPEC.md`
before its code, reading the core widget closest to it (the Kanban board is
the first).

## Rules

- **The spec comes first, and stays true.** A change in behaviour changes
  `SPEC.md` and its tests in the same pull request.
- **No placeholder past a draft.** Once `status` is `beta` or `stable`, the
  widget is on the site's catalog (`scripts/widgets/catalog.mjs`): a `TODO` left by
  `pnpm new-widget` in the spec, the `package.json` description or the
  changelog fails `pnpm check:widgets`.
- **Every criterion has a proof** ([ADR 0032](../docs/decisions/0032-tests-keep-bar.md),
  [testing.md](../docs/operations/testing.md)): a test that clears the
  keep bar, named for the criteria it proves (`it("AC-n …")`, or
  `it("AC-1, AC-3 …")`), using `renderWithGrist(<App />, { widget, rows })`;
  or, when none does, the spec says so after the criterion, with where its
  proof is: `(no test: <why>; proof: <where>)`, such as the real-Grist
  check's screenshots for layout. `pnpm check:widgets` refuses a criterion
  with neither.
- **The standard criteria** ([ADR 0018](../docs/decisions/0018-standard-criteria.md)):
  every spec lists `AC-volume`, `AC-keyboard`, `AC-narrow` and
  `AC-readonly` in its "Standard criteria" section, as `new-widget` writes
  them. `AC-volume` has its test, `expectVolume(<App />, widget, demo)`
  (5,000 rows from the demo data, at most `VOLUME_NODES` DOM nodes); the
  real-Grist check (`--standard`) checks the other three. A widget that
  makes an element per distinct value (a category, a group) caps or pages
  them, and adds a volume test with that column `unique`.
- **UI from `@shared/ui/*` only** (the shadcn components, one copy). A
  missing component is added once, to `widgets/_shared/`, with
  `pnpm dlx shadcn add <name>` run there.
- **No colour, pixel size or arbitrary Tailwind value** in a widget's code:
  the theme (`@shared/theme.css`) holds them. Third-party views take their
  colours from the theme's CSS variables.
- **English and French,** through `useT(messages)`. A key missing from
  either dictionary fails the typecheck.
- **The lowest access that works;** `full` only to write, and said in the
  spec's Access section.
- **Data is never rendered as HTML.** No `dangerouslySetInnerHTML` or
  `eval`. Links and sources from data go through `httpUrl()` from
  `grist-widget-sdk` (http(s) only): lint refuses any other computed `href`
  or `src` on an HTML element (a lowercase tag; a component's props aren't
  seen), and any `srcDoc`. A URL the widget makes itself (a `blob:` of an
  attachment it fetched, a `mailto:`) disables that line with its reason,
  for review.
- **A Content Security Policy in every page** ([ADR 0016](../docs/decisions/0016-widget-csp.md)),
  written by the build (`_shared/csp.mjs`): scripts from the widget's own
  files only. The build ships Grist's plugin API with the widget, a pinned
  copy (`_shared/plugin-api.mjs`); `index.html` keeps docs.getgrist.com's
  for `pnpm dev`. A widget that loads from elsewhere
  says so in its spec's front matter, `csp:` (`connect-src https://host`;
  `img-src`, `font-src`, `style-src`, `frame-src`, `media-src`,
  `object-src`), never scripts or eval. `grist` stands for the document's
  own server and allows every http(s) origin: it is what a widget calling
  Grist's REST API needs, and `check-widgets` requires it then. A new
  `connect-src` host is a new outbound host.
- **A linking alert only where the link is needed:** a widget that shows
  the row selected in another section, in every mode, declares
  `requiredLinking: "target"`; one that is there to drive other sections,
  `"source"` (with `allowSelectBy`). One that works unlinked in any of its
  modes declares neither: a false alert is worse than none. The real-Grist
  check (`--standard`) opens each widget in a section linked to none
  ([ADR 0018](../docs/decisions/0018-standard-criteria.md)).
- **"Report a problem"** ([ADR 0019](../docs/decisions/0019-report-a-problem.md)):
  the declaration says `reportUrl: reportUrl()` (`@shared/report-url`), the
  widget bug form prefilled with its slug and version; `check-widgets`
  checks it. Nothing is sent from the widget.
- **No API key in widget options** ([ADR 0010](../docs/decisions/0010-api-keys.md)).
- **Dependencies are `catalog:` versions.** A dependency only one widget
  needs goes in its own `package.json`.
- **Licences on the allow list** ([ADR 0015](../docs/decisions/0015-widget-licences.md)),
  for every package the build ships: MIT, ISC, BSD, Apache-2.0, 0BSD,
  Unlicense, CC0-1.0, BlueOak-1.0.0, and OFL-1.1 for fonts. Copyleft (MPL,
  EPL, LGPL, GPL) only as the other side of an OR. The build writes
  `dist/licenses.json`, which `check-widgets --sizes` checks, and
  `dist/THIRD-PARTY-NOTICES.txt`, each package's licence and notice
  files, shipped with the widget.

## Releasing

To release a widget, raise its `version` in its `package.json`, and add its entry on top of the widget's `CHANGELOG.md`
(`## x.y.z (date)`, then what changed for the people using it; the check
fails without it). Follow semver from the person's side:
- a fix is a patch;
- a new option or behaviour is a minor;
- a column, access or behaviour change that breaks a document already
  using it is a major.

Every release is the maintainer's approval
([ADR 0031](../docs/decisions/0031-publication.md)): a pull request that
changes a widget's version is a publication: it raises the site's
version too (`apps/www/package.json`), or no run releases it
([site deploy](../docs/operations/site-deploy.md)). It merges once its
release review is posted and answered, at the head that review read, as
the agent's. The maintainer's approval of the `publication` environment then releases it (`AGENTS.md`'s
"Who merges what"); a version they refuse is reverted. A change can merge
without raising it, as the agent's, with a warning where the `guardrails`
check finds one (a widget's `csp:`, its `index.html` or `public/`, a raised
`bundle-kb:`, a criterion removed: [guardrails](../docs/operations/guardrails.md)):
it publishes no version and changes no served demo document
([site deploy](../docs/operations/site-deploy.md)), and its release is
prepared when the maintainer asks for one (`release-widgets`). `/dev/` serves `main`
on the dev origin only (`dev.gristwidgets.com`), which no released widget
shares.

On the merge, once the maintainer approves it, the publication
(`publish.yml`) builds that version once into the `widgets-dist` branch. Both origins then serve it at
`/widgets/<slug>/<version>/`, on its major's channel `/v<major>/` (the
install URL) and at `/latest/`
([ADR 0013](../docs/decisions/0013-widget-channels.md),
[site deploy](../docs/operations/site-deploy.md)). A change merged without a
new version publishes no version, and a released version is never rebuilt:
the pull request's summary lists those widgets, and a widget release,
prepared when the maintainer asks for one (`release-widgets`), raises them
([ADR 0026](../docs/decisions/0026-one-maintenance-model.md)).
Before releasing, check what `main` holds in a real Grist document at
`/widgets/<slug>/dev/`; a pull request's preview serves its branch the same
way. Whoever merges a widget's pull request reads its "Compared with the
last release" lines in the `widgets` job's summary first. When pixels
changed, open the `-diff.png` in the screenshots artifact and say in the
pull request whether the change is intended. "Unchanged" proves nothing
the widget's own tests don't: the pull request's own code made the report.

## Commands

Run these from the repository root.

| Intent | Command |
| --- | --- |
| Start a widget (pnpm new-widget does the same) | `node scripts/widgets/new-widget.mjs <slug>` |
| The issue labels from the catalog, `widget:<slug>` and `area:*` (the labels workflow writes them on main) | `node scripts/widgets/labels.mjs` |
| Check every widget's spec, criteria, declaration and design rules (pnpm check:widgets does the same) | `node scripts/widgets/check-widgets.mjs` |
| Test one widget | `pnpm --filter @grist-widgets/kanban-board test` |
| Type-check it | `pnpm --filter @grist-widgets/kanban-board typecheck` |
| Lint it | `pnpm --filter @grist-widgets/kanban-board lint` |
| Build it | `pnpm --filter @grist-widgets/kanban-board build` |
| Test the shared package | `pnpm --filter @grist-widgets/shared test` |

For every widget at once, as CI runs it:
`pnpm --filter "./widgets/**" -r --workspace-concurrency=1 run <script>`.
After a build, `node scripts/widgets/check-widgets.mjs --sizes` checks each
bundle against its budget (`bundle-kb` in the spec, 125 KB gzipped by
default), and that `dist/` holds only the widget's `index.html`, the one
page that carries its policy (ADR 0016), and the types a build ships
(`scripts/widgets/dist.mjs`'s `SHIPPED`: scripts, styles, fonts, raster
images, data, text). An SVG, HTML or XML file is refused, so draw an SVG
as a component: one in `public/`, or an import Vite doesn't inline, is
emitted as a file. In a real Grist (Docker), with axe and a dark screenshot:
`pnpm e2e:grist widgets/<slug> --build --axe --themes --standard` (the
standard criteria: 320 and 1,280 px, the keyboard path, read-only). With
`--baseline <a checkout of widgets-dist>`, it also compares each widget's
frame with its last release's, in each theme (`<slug>-diff.png`, the
changed pixels in red); CI does, and reports it in the job summary without
failing on it: a change that looks wrong there is for the review.

## Path map

| Concept | Path |
| --- | --- |
| The pilot widget | `kanban-board/` |
| Shared shadcn components | `_shared/ui/` |
| Shared components from other shadcn registries (kibo-ui's Gantt) | `_shared/kibo-ui/` |
| Typed fields from a column's Grist type (Record editor, Bulk editor) | `_shared/grist-fields.ts` |
| The AC-volume test's helper, rows and budget (ADR 0018) | `_shared/testing.ts` |
| A cell as text, in the person's language (Document template, Mail merge) | `_shared/cell-text.ts` |
| The theme | `_shared/theme.css` |
| Translations | `_shared/i18n.ts` |
| Vite and Vitest configuration | `_shared/vite.ts` |
| Grist's plugin API each build ships, pinned (ADR 0016), and the committed copy | `_shared/plugin-api.mjs`, `_shared/plugin-api/` |
| ESLint configuration | `_shared/eslint.config.js` |
| shadcn configuration | `_shared/components.json` |
| The checker | `../scripts/widgets/check-widgets.mjs` |
| The generator | `../scripts/widgets/new-widget.mjs` |
| The real-Grist check | `../scripts/real-widgets/e2e-grist.mjs` |
