# CLI reference (/docs/cli)

The CLI's commands, from scaffolding a widget to protecting its
repository. [Your first widget](/docs/quickstart) walks through them in
order; to start from GitHub instead of a terminal, see
[Start from the template on GitHub](#start-from-the-template-on-github):
both give the same code.

## `npm create grist-widget` [#npm-create-grist-widget]

```bash
npm create grist-widget my-widget
cd my-widget
pnpm dev
```

Then open `http://localhost:5173/demo/index.html`: the widget in real Grist,
running in the browser (no Docker, nothing saved), on the dev server's
build, so edits reload in place. The scaffold ships that demo page
(`public/demo/`) for its starting widget; `pnpm demo --save` regenerates it
once the widget's tables change.

The template is embedded directly in the CLI. Nothing is fetched from GitHub or npm
at scaffold time; the dependency install right after is the only network
access any of this makes. Scaffolding via the CLI is the same starting
point as [grist-widget-template](https://github.com/ArthurBlanchon/grist-widget-template),
so both paths converge on identical code.

### Start from the template on GitHub [#start-from-the-template-on-github]

Instead of a terminal: open
[grist-widget-template](https://github.com/ArthurBlanchon/grist-widget-template/generate),
and check **Include all branches** on the next page, so the copy comes
with its `dev` and `gh-pages` branches and GitHub Pages needs no setting.
An AI coding agent (Claude, Codex, Cursor) works on the copy once its
GitHub App is installed on it. From there, the widget is the same as a
scaffolded one: [Your first widget](/docs/quickstart) from step 3.

The scaffold is a list of a table's rows, each opened in its form, for you
to give [the heart](#the-heart-of-a-widget) your widget needs. Its
dependencies install automatically, with pnpm, whichever package manager
runs the command: the widget's workflows install with pnpm and only read
its lockfile. Without pnpm installed, nothing is installed and the CLI says
how to get it. Run `npm create grist-widget` with no name, and it asks for
one.

### What you get [#what-you-get]

<Files>
<File name="index.html" />

<Folder name="src" defaultOpen>
<Folder name="app" defaultOpen>
<File name="App.tsx" />

<File name="App.test.tsx" />

<File name="App.smoke.test.tsx" />

<File name="demo.ts" />

<File name="document.ts" />
</Folder>

<Folder name="components">
<Folder name="grist" />

<Folder name="ui" />
</Folder>

<Folder name="lib">
<Folder name="grist" />
</Folder>

<File name="index.css" />

<File name="main.tsx" />
</Folder>

<File name="SPEC.md" />

<File name="oxlint.config.ts" />

<File name=".prettierrc" />

<File name="package.json" />
</Files>

- `index.html` has the `grist-plugin-api.js` script tag wired in.
- `vite.config.ts` is one line onto [the build](#the-build) that comes
  with `create-grist-widget`.
- `src/main.tsx` is one call to [`mountGristWidget()`](/docs/sdk/api/app):
  the widget inside Grist, a local-dev or release page anywhere else. It
  reads what `src/app/App.tsx` exports, so it is never edited.
- `src/app/` is the widget, and everything in it is yours. `src/app/App.tsx`
  declares the widget with `defineGristWidget()` (access, title), lists its
  settings, and draws it: the page every widget has, around
  [its heart](#the-heart-of-a-widget), here a list. Put the widget's other
  files (components, hooks, helpers, assets) next to it.
- `src/app/App.test.tsx` is a working test of that widget, using
  `renderWithGrist(<App />, { widget, … })` on the tables of
  `src/app/document.ts` — run it, then edit it alongside `App.tsx`.
  `src/app/demo.ts` holds the tables of the demo page.
- `SPEC.md` is the widget's contract: its job, its columns, its access and
  its acceptance criteria, each named by a test.
  [`spec`](#spec--the-widgets-contract-checked) holds the code to it.
- `src/app/App.smoke.test.tsx` checks that the widget renders inside an
  emulated Grist, whatever the widget does
  ([Smoke test](/docs/emulator/testing#smoke-test)).
- `src/components/grist/` and `src/lib/grist/`
  ([the catalog's components](#the-catalogs-components)),
  `src/components/ui/` (shadcn's) and `src/index.css` (the theme) are yours
  too. `src/main.tsx`, the workflows and the build configuration
  belong to the template: their changes ship with new CLI releases
  ([Upgrading a widget](/docs/cli/upgrading) lists them).
- Tailwind preconfigured for theme-aware widgets (light / dark / system).
- Prettier and [Oxlint](#the-lint-rules).
- `tsconfig.app.json` and `tsconfig.node.json` extend the TypeScript settings
  `grist-widget-sdk` ships, so compiler-setting changes arrive with SDK
  updates. Each keeps only the widget's own files, paths and types.
- `pnpm-lock.yaml` in the first commit: the CLI installs with pnpm before
  committing, so dependency versions and their integrity hashes are pinned
  from the start. A widget scaffolded within a day of a release also gets
  age-check exceptions for the SDK and CLI versions it was made with, written
  by pnpm itself (see the template README).

After scaffolding, the first edits are typically `SPEC.md`, what the widget
you want does ([`spec`](#spec--the-widgets-contract-checked) holds the code
to it), then the heart in `src/app/App.tsx`.
For a pattern close to yours (drag and drop, writes, attachments, a map),
read a [catalog widget](/widgets/): each
has its spec, its code and its tests in
[`widgets/<slug>/`](https://github.com/ArthurBlanchon/grist-widget-sdk/tree/main/widgets).

## The commands [#the-commands]

This is what `create-grist-widget --help` prints, every command and option:

```text
create-grist-widget — scaffold a Grist custom widget, offline

Usage:
  npm create grist-widget <name> [options]       Scaffold into ./<name>
  create-grist-widget create <name> [options]    Same as above, explicit
  create-grist-widget init [options]             Scaffold into the current directory
  create-grist-widget update [--dry-run] [--no-pr] [--branch <name>] [--min-age-days <n>] [--json] [--try]
                                                 At origin/dev: the newest create-grist-widget and
                                                 grist-widget-sdk at least 7 days old, installed exactly,
                                                 upgrade run, committed on a branch and opened as one pull
                                                 request into dev (with gh). --min-age-days only waits
                                                 longer. --try (sdk-update.yml): commits kept local,
                                                 no origin check, no push
  create-grist-widget upgrade [--force] [--json] Bring the template's files up to this CLI's
                                                 (run it on dev, in a widget: pnpm exec create-grist-widget upgrade);
                                                 --force overwrites a src/main.tsx or file of the widget's own;
                                                 --json prints its report as one JSON line
  create-grist-widget demo [--port <n>]          Open the widget in a real Grist on this machine
                                                 (needs Docker; in a widget: pnpm demo)
  create-grist-widget demo --save                Write public/demo/: the widget's demo page and
                                                 document, a real Grist from static files (Docker)
  create-grist-widget release <patch|minor|major> [--branch <name>] [--no-pr]
                                                 At origin/dev: bump the version, write CHANGELOG.md from
                                                 what dev has that main doesn't, commit on release/v<version>
                                                 and open its pull request into dev (with gh); merging it,
                                                 then dev into main, releases (in a widget: pnpm release minor)
  create-grist-widget protect [--dry-run]        After the first release: the repository's rulesets
                                                 (main, dev, tags), private vulnerability reporting
                                                 and GitHub Pages, with your gh CLI
  create-grist-widget check [<widget dir>...] [--axe] [--themes] [--strict-console] [--standard]
                           [--baseline <dir>] [--browser chromium|firefox] [--build] [--out <dir>]
                                                 The widget's build (dist/) in a real Grist (Docker):
                                                 it renders, with no uncaught error; --axe, --themes,
                                                 --strict-console and --standard add the catalog's
                                                 criteria, --baseline <gh-pages checkout> compares it
                                                 with its last release, pixel by pixel; --browser firefox
                                                 opens it in Firefox instead of Chromium. Needs
                                                 playwright and axe-core in the widget's devDependencies
  create-grist-widget spec [<widget dir>...]     The widget's SPEC.md against its tests and its declaration:
                                                 every acceptance criterion (**AC-1**) is named by a test
                                                 (it("AC-1 …")) or says "(no test: <why>; proof: <where>)";
                                                 its Columns table, title and access are the declaration's;
                                                 AC-volume, when the spec lists it, has a test that calls
                                                 expectVolume() (in a widget: pnpm spec)
  create-grist-widget verify-release <version url> [--channel <url>]... [--version <x.y.z>] [--wait <s>]
                                                 After a deploy: the version's folder and the files it
                                                 references answer, each channel (/latest/) serves the
                                                 same build, and its metadata names --version
  create-grist-widget release-check [--site <gh-pages checkout>] [--head <sha>] [--base-ref <ref>]
                           [--repo <name>] [--owner-repo <owner/repo>]
                                                 On a pull request into main (ci.yml runs it): a build
                                                 that differs from the published v<version>/ needs a
                                                 new version, and the version's commit comes last
  create-grist-widget manifest --base <path> [--dist <dir>] [--owner-repo <owner/repo>]
                                                 Write <dist>/grist-widget.json (default dist/), the
                                                 widget's Grist manifest (run by the deploy workflow
                                                 after vite build; --owner-repo defaults to
                                                 $GITHUB_REPOSITORY)

Options (create / init):
  --yes            Skip interactive prompts, use defaults/flags only
  --no-install     Don't run the package manager install automatically
  --pm <name>      Install with this package manager instead of pnpm (the
                    widget's workflows use pnpm and only read its lockfile)
  --name <name>    (init only) Widget name — default: the current directory's name
  --force          (init only) Overwrite files that already exist and differ
                    from the template

  --help, -h       Show this help
  --version, -v    Show this CLI's version

Every widget starts from the template. For patterns (drag and drop, writes,
attachments, maps…), read a catalog widget's spec, code and tests:
https://gristwidgets.com/widgets/

Note: "create", "init", "upgrade", "demo", "release", "protect", "manifest",
"list" and "use" are themselves valid widget names: use
"create-grist-widget create <name>" for one of those.
```

`demo` and `demo --save` open the widget on sample rows from its declared
columns. Export `demo` from `src/app/demo.ts` (a `GristWidgetDemo` from
`grist-widget-sdk`) and they open your data instead: its tables with typed
columns (references, lists of references and attachments included), the
rows, the choices and their colours, the Text columns Grist shows as links
(`hyperlinks`, a cell being its label then its URL), the format of a
number or a date (`formats`), which column each declared one maps to, and
the widget's options. An attachments cell names files of
`src/app/demo/`, which `pnpm demo`'s document gets as attachments (the
demo page's doesn't: grist-static has none).

### `init` — scaffolding into an already-initialized directory [#init--scaffolding-into-an-already-initialized-directory]

`create` refuses a non-empty target directory. `init` is the fix for the
case that comes up constantly with cloud coding agents, which typically
start from an already-cloned or already-`git init`'d repo rather than an
empty one:

```bash
mkdir my-widget && cd my-widget
git init   # or: this is already a repo clone
npx create-grist-widget init
```

Files that already exist and are identical to the template are left
untouched; the five identity-bearing files (`package.json`, `README.md`,
`CHANGELOG.md`, `index.html`, `src/app/App.tsx`) get the usual name/title
substitution even if present, and the README loses the template's own
maintainer notes. Anything else that already exists **and** differs from the
template's own copy stops the run and lists the conflicting paths — pass
`--force` to overwrite anyway. If `.git` already exists, `init` never
auto-commits; review and commit the result yourself. If it doesn't, `init`
sets up `main` + `dev` and an initial commit exactly like `create` does.

### `upgrade` — picking up template changes [#upgrade--picking-up-template-changes]

```bash
git switch dev
pnpm exec create-grist-widget upgrade
```

Run inside a widget, on `dev` with nothing uncommitted, after updating its
`create-grist-widget` dependency. It rewrites the template's files
(`src/main.tsx`, the workflows, the build configuration) to this version's
copies, deletes the ones earlier templates wrote that are gone now, and
merges the template's scripts and dependency versions into `package.json`.
Nothing of the widget's own is touched. It refuses to run on
`main`, with uncommitted changes, or on a widget still in `src/App.tsx`, and
to overwrite a `src/main.tsx` the widget changed (`--force` overrides).
`--json` prints its report as one line of JSON for tools, which is what
`update` reads: the files written and deleted, the `package.json` changes,
the tsconfigs it couldn't read (`tsconfigsUnreadable`), the SDK names
left to change by hand (`sdkNamesLeft`), and the printout (`text`).
[Upgrading a widget](/docs/cli/upgrading#template-changes) has the details.

### `demo` — the widget in a real Grist on your machine [#demo--the-widget-in-a-real-grist-on-your-machine]

```bash
pnpm demo                 # in a widget; same as pnpm exec create-grist-widget demo
pnpm demo --port 9090  # Grist on another port than 8484
```

Needs Docker, for this command only. It starts the widget's Vite dev server
and a Grist from a pinned Docker image, without authentication, then creates
a document: the widget's demo data (`src/app/demo.ts`, below) when it has
some, otherwise a table with a typed column per declared column and sample
rows; and the widget's section with the access it requests, every column
mapped and linked to the table. It prints the URL that
opens that page, signed in as the local default user. Edits reload in place;
Ctrl-C stops Grist and the dev server, and the next run starts from a fresh
document. The widget gets the plugin API from that Grist rather than
docs.getgrist.com, so the demo works offline. That Grist doesn't check for a
newer version of itself either: the image is pinned, so it would only show
an "outdated" banner.

It is real Grist, not the emulator, so it shows what `pnpm test` can't: the
real handshake, column mapping and theme. It doesn't replace the `dev`
branch's `/dev/` preview in your own documents, with your data.

#### `demo --save` — a demo page anyone can open [#demo---save--a-demo-page-anyone-can-open]

```bash
pnpm demo --save          # writes public/demo/demo.grist and public/demo/index.html
```

Generates the same document as `pnpm demo` in the same Docker Grist, and
writes it with a page that opens it in Grist running in the browser, from
static files ([grist-static](https://github.com/gristlabs/grist-static), the
pinned version gristwidgets.com serves). No server, no account, nothing
saved: a link you can put in a README.

Commit both files. Vite copies `public/` into every build, so each deployed
channel serves its own demo next to the widget: `…/latest/demo/`,
`…/v1.2.0/demo/`, `…/dev/demo/`. The document holds a placeholder widget URL
that the page points at the build beside it (`../`) before Grist opens it,
so one document serves every channel and host. Its widget section's title
is a placeholder too, which the page replaces with the widget's title (the
one in `public/demo/index.html`).

To change the demo data, open `public/demo/demo.grist` in any Grist (import
it as a document), edit it, and download it back over the file; leave the
widget section's URL and title as they are. Attachments and imports aren't
available in grist-static.

### `spec` — the widget's contract, checked [#spec--the-widgets-contract-checked]

```bash
pnpm exec create-grist-widget spec
```

`SPEC.md`, at the widget's root, says what the widget does before its code
does it: who it is for, the columns it maps, the access it asks for, and
acceptance criteria. `spec` checks that the widget still says the same:

- **Every acceptance criterion has its test.** A criterion is a list item
  `- **AC-1** Given a row, its title is shown.`; its test is named for it,
  `it("AC-1 shows the row's title", …)` or `test(…)`, in `src/`. One test
  may name several (`it("AC-1, AC-3 …")`); a skipped test doesn't count. A
  criterion no test can prove says so, and where its proof is:
  `(no test: needs a browser; proof: the real-Grist check)`.
- **The columns are the declaration's,** both ways: each row of the
  `## Columns` table (`| Column | Type | Required | Use |`) is a column
  `defineGristWidget()` declares, with the same types, required or not, one
  column or `several columns`. The table a reference points to and a
  DateTime's zone (`Ref:People`, `DateTime:UTC`) are the declaration's: the
  spec may write them or only the type.
- **The title and the access are the declaration's:** `title:` and
  `access:` (`none`, `read table` or `full`) in the front matter.
- **A standard criterion the spec lists is held.** Under
  `## Standard criteria`, `**AC-volume**` needs a test named for it that
  calls [`expectVolume()`](/docs/emulator/testing#volume). `AC-keyboard`,
  `AC-narrow` and `AC-readonly` are proved in a real Grist, by
  `check --standard`. A widget answers only for those it lists.

It reads the declaration by importing `src/app/App.tsx` through the
widget's own Vite configuration, and exits 1 with each disagreement on a
line of its own.

A scaffolded widget starts with the `SPEC.md` of its example, `pnpm spec`,
and a step in `ci.yml` that runs it on every pull request. A widget made
before that gets the script and the step from `upgrade`; the step does
nothing until its `SPEC.md` names a criterion (`**AC-1**`), so a `SPEC.md`
that only declares a [`csp:`](#the-build) is left alone.

### `manifest` — the widget's Grist manifest [#manifest--the-widgets-grist-manifest]

The deploy workflow's build job runs it after `vite build`:

```bash
pnpm exec create-grist-widget manifest --base "/<repo>/v<version>/"   # --owner-repo defaults to $GITHUB_REPOSITORY
```

It writes `dist/grist-widget.json`, served next to `index.html` on every
channel (`/v<version>/`, `/latest/`, `/dev/`). The file is a Grist custom
widget entry, the format of the widget lists a self-hosted Grist reads
through `GRIST_WIDGET_LIST_URL`:

```json
{
  "name": "Task board",
  "widgetId": "@you/task-board",
  "url": "https://you.github.io/task-board/v1.2.0/",
  "published": true,
  "accessLevel": "full",
  "columns": [{ "name": "Title", "type": "Text" }, { "name": "Status", "type": "Choice" }],
  "renderAfterReady": false,
  "description": "Tasks as cards, one column per status.",
  "authors": [{ "name": "you", "url": "https://github.com/you" }],
  "lastUpdatedAt": "2026-11-07T12:00:00.000Z",
  "gristWidgetSdk": {
    "schema": 1, "channel": "release", "version": "1.2.0", "license": "MIT",
    "repository": "https://github.com/you/task-board",
    "sdk": "0.9.1", "createGristWidget": "0.9.1"
  }
}
```

`name`, `description`, `accessLevel` and `columns` come from the widget's
declaration, so the manifest always says what the widget
declares. A `/dev/` build is marked `"published": false`: listed, but not
offered in Grist's widget picker. `gristWidgetSdk` holds what Grist doesn't
read: the widget's version and license, and the SDK and CLI versions it was
built with.

> `create`, `init`, `upgrade`, `demo`, `release`, `protect`, `manifest`,
> `list` and `use` are themselves valid widget names, but
> `create-grist-widget <one of them>` runs that command (`list` and `use`
> are retired, and say so). Use the explicit form
> (`create-grist-widget create list`) for a widget with one of these names.

## The build [#the-build]

`vite.config.ts` calls `widgetViteConfig()` from `create-grist-widget/vite`,
the build the catalog's widgets use too. It arrives with the
`create-grist-widget` dependency, so a fix to it is a dependency update, not
a file to copy. It sets up React, Tailwind, the `@` alias and Vitest
(jsdom), and `pnpm build` adds three things to `dist/`:

- **A Content Security Policy**, written into the built page as a `<meta>`:
  scripts and requests from the widget's own files only, with no inline
  script and no eval; styles, images and fonts from its own files too, or
  inline (a `style` attribute or a `<style>` element, a `data:` or `blob:`
  image, a `data:` font).
  A widget that reaches another host declares it in the front matter of a
  `SPEC.md` at its root:

  ```md title="SPEC.md"
  ---
  csp: connect-src https://api.example.com; img-src https://images.example.com
  ---
  ```

  `grist` stands for the document's own Grist server, which no build can
  know: `csp: connect-src grist` for a widget that calls
  [`fetchWithAuth()`](/docs/sdk/guide/attachments-and-rest). The policy then
  allows any server, and the widget narrows its `connect-src` as it starts, to
  the document's Grist, its own site and the hosts you declared. Written in
  another directive, `grist` keeps allowing any server. Nothing is narrowed
  where the widget can't be sure that Grist's files come from the address Grist
  gives: on a Grist whose API is at another address than its pages, or whose
  address a policy can't name (IPv6, an underscore), and without full access.
  Sources can be added to `connect-src`, `img-src`, `font-src`,
  `media-src`, `frame-src`, `style-src` and `object-src`, never to scripts, and a value the build
  can't accept fails it with the reason. The dev server sets no policy, so
  look at the built widget: [`check`](/docs/cli/checking) prints each
  request its policy refused.
- **Grist's plugin API, shipped with the widget.** `index.html` keeps the
  `docs.getgrist.com/grist-plugin-api.js` tag, which `pnpm dev` loads; the
  build replaces it with a pinned copy next to the page, checked by its
  sha512, then minified, so a released widget runs no script but its own.
- **The licences of what it ships**: `dist/licenses.json` (name, version,
  SPDX licence) and `dist/THIRD-PARTY-NOTICES.txt` (each package's licence
  and notice files).

A widget that a Grist document can hold, instead of its address, says so in
its `SPEC.md`: `saved: on a click`, or `saved: by itself`. Its settings then
offer to save it there, and [bring it up to
date](/docs/sdk/guide/saved-in-the-document#save-it-there). The build also
writes `dist/saved.json`: the whole widget in one page, compressed, with its
`version` and the `sha256` of its `html`. That page has nowhere to fetch a
file from, so the build stops on a script loaded later (`lazy()`) or an image it
would have to load; a file in `public/` is left out, and so are the widget's
own fonts. [`check`](/docs/cli/checking) runs the widget from the document as
well.

A widget whose `SPEC.md` says `access: none` or `access: read table` takes the
[document's theme](/docs/sdk/guide/linking-and-theme#a-theme-for-one-document)
and can't give it: its build leaves that part of the settings out.

The build needs `index.html` to keep its `<meta charset>` and that script
tag: without one of them it stops and says which.

## The lint rules [#the-lint-rules]

`pnpm lint` runs [Oxlint](https://oxc.rs/docs/guide/usage/linter).
`oxlint.config.ts` re-exports `create-grist-widget/oxlint`, the rules the
catalog's widgets pass too. Besides what is wrong or useless in JavaScript,
TypeScript and React (its hooks included), they refuse what lets a document's
content attack the person reading it:

- `dangerouslySetInnerHTML` and `srcDoc` (`grist/no-html`): data is never
  rendered as HTML.
- `eval`, which the built widget's policy refuses as well.
- A computed `href`, `src`, `srcSet`, `action`, `formAction`, `poster`,
  `data` or `xlinkHref` on an HTML element that doesn't go through
  [`httpUrl()`](/docs/sdk/api/helpers#httpurlvalue) (`grist/http-url`): a link from a cell can
  be `javascript:`, and `httpUrl()` keeps `http(s)` only.
- The `grist` global: a widget reads Grist through the SDK.

They also refuse a cell converted by hand (`grist/no-hand-parsing`), such as
`Number(row.Price)`, `new Date(row.Due)` or `cell[0] === "L"`: the SDK has
read it already, and `Number(null)` turns a hidden amount into 0.

A URL the widget made itself (a `blob:` of an attachment it fetched, a
`mailto:`) says so on the line, for whoever reviews it:

```tsx
export function Preview({ blobUrl, name }: { blobUrl: string; name: string }) {
  // oxlint-disable-next-line grist/http-url -- a blob: URL of the attachment this widget fetched
  return <img src={blobUrl} alt={name} />
}
```

A component `shadcn add` wrote into `src/components/ui/` is checked like the
rest of the widget. The rule sees HTML elements only: a component that
forwards `href` or `src` to one (`<BreadcrumbLink href={…}>`) has to be given
`httpUrl(…)` too, and lint won't say so.

## The catalog's components [#the-catalogs-components]

The [catalog's widgets](/widgets/) are drawn with one small library of Grist
components, built on shadcn's. A new widget starts with a copy of it, as
source, and uses it wherever a component fits, in place of a page, a field, a
cell, a form or a settings panel of its own: that is what keeps a column's
type, a hidden cell, the keyboard and both themes right in every widget. The
template's `AGENTS.md` tells an agent the same.

It is in:

- `src/components/grist/`: the components.
  - `frame.tsx`: `WidgetFrame`, the page around
    [a widget's heart](#the-heart-of-a-widget), with what a heart takes from
    it: `Box`, a cell changed in place; `Thumb`, a row's picture;
    `useTable()`, any table of the document; `NotCounted`, the rows a total
    leaves out; `Count` and `Tools`, what the heart counts and its own
    buttons, in the page's header. The frame draws the search and the
    filters itself: the heart is given the `rows` they let through, `all`
    of them, and `filtering`; `find={false}` leaves them out.
  - `find.tsx`: a person's own search and filter, kept in their browser and
    never in the widget's options. The frame uses it; a page without the
    frame takes `findIn()`, `SearchAndFilter` and `FilterBar` from it.
  - `slide.tsx`: `SlideButton`, a camera button that opens a dialog with
    what the widget shows as a 16:9 page for a slide, to scale; the person
    can change its title, the line beside it and whether the day shows, and
    what the widget offers of its own in `options` (a switch, or a list),
    each change showing at once, then download it as an image (PNG) or copy
    it. It draws the page; the widget gives the content,
    drawn for a slide and never more than one holds: `SlideFit` keeps
    the pieces of a list that fit whole (the widget's own components, so
    that they show there what they show in the widget), `SlideMore` says how
    much is left out, `SlideLegend` what its colours mean. No library: the browser draws it.
  - `field.tsx`, `fields.ts`: `FieldControl`, the input each Grist column
    type takes (text, number, toggle, date, choice, choice list, reference),
    for a value that isn't a record's: one to set on many rows, a filter.
  - `cell.tsx`: `CellView`, a cell drawn as Grist's grid shows it, and
    `cellLine()`, the same as text.
  - `chart-view.tsx`, `series.ts`: a chart, and the totals it draws.
  - `files.tsx`, `files-field.tsx`: an attachment's preview and thumbnail,
    and `FilesField`, which lists a cell's files, adds one by a button or a
    drop, and removes one.
  - `use-grist-form.ts`, `grist-field.tsx`: `useGristForm()`, a record's form,
    with the `GristField` and `GristSave` that draw it. A field says itself
    what it holds, why it can't be saved, that it is hidden, or that a
    colleague changed it meanwhile, with the choice between the two values:
    it takes no value, no error and no handler. The columns' order, and the
    ones hidden, required or read-only, come from the widget's options.
  - `record-sheet.tsx`, `form-settings.tsx`: `RecordSheet`, the side panel
    that edits one record with that form; `readFormFields()`, the fields a
    person chose and their order.
  - `settings.ts`, `settings-view.tsx`: `defineSettings()`, the widget's
    settings, and `settingsView()`, which draws and saves them
    ([below](#a-widgets-settings)).
  - `ref-shown.ts`: what a reference shows. A widget follows the column's
    own choice in Grist; with `refs: shownRefs()` in its settings, a person
    may have this widget show another column of the referenced table. The
    frame applies it to the rows, the form, the search and the menus.
  - `shell.tsx`: `WidgetShell`, the widget's page, `WidgetNote`, its few
    words when there is nothing to show, and `WidgetSkeleton`, the grey
    shapes it draws under its header while Grist is read (`shape`: `rows`,
    `board` or `chart`): a widget draws its content once, when it has all
    it needs.
  - `messages.ts`, `form-messages.ts`, `files-messages.ts`,
    `settings-messages.ts`, `chart-messages.ts`: the components' words, in
    English and French.
- `src/components/ui/`: the shadcn components they use, the catalog's copies.
- `src/lib/grist/`: translations and link helpers.
- `src/index.css`: the theme tokens the catalog adds to shadcn's (a warning
  tint, category colours, a scale) and the `bg-data` utility.

The files are the widget's own, linted and built with it, and no upgrade
changes them. The library has no version: this site's shadcn registry holds
what the catalog uses at the last publication. To take the current files, run
this, then read the difference in `git diff`: it also undoes the widget's own
changes to them, and a theme token already in `src/index.css` keeps its value.

```bash
pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite
```

A widget made before the template had them gets them with the same command,
without `--overwrite`, which asks before it writes over a file. Its own page
goes on working, and it uses the components it wants. Before the command:

- **The widget is on the template's Base UI components**: `"style":
  "base-nova"` in `components.json`, and `@base-ui/react` in `package.json`.
  The item installs no package, because a new widget has them all. One made
  with `create-grist-widget` 0.18.0 or before adds `date-fns`
  (`pnpm add date-fns`), or its build can't find it; one made before the
  charts, `recharts` too. A widget made from an earlier template (`radix-nova`)
  [moves first](/docs/cli/upgrading#the-templates-files): on it, the command stops where a
  component differs, and what it wrote doesn't compile.
- **`grist-widget-sdk` and `create-grist-widget` are up to date**
  ([`create-grist-widget update`](/docs/cli/upgrading#sdk-updates)): the
  components follow the catalog, which uses the current SDK, and `pnpm lint`
  accepts them from `create-grist-widget` 0.18.0.

A form or a cell that shows attachments reads them from the document's Grist
server, and adds them there. The built widget's Content Security Policy
refuses that unless its `SPEC.md` says so, as a new widget's does (see
[The build](#the-build)); the dev server sets no policy, so only the built
widget shows it:

```md title="SPEC.md"
---
csp: connect-src grist; object-src blob:
---
```

A widget that has
`src/components/grist/settings.tsx`, from before `defineSettings()`, deletes
that file and [declares its settings](#a-widgets-settings) instead. One that
has `form.tsx`, `form-state.ts` or `number.ts` there, or
`src/lib/grist/stored.ts`, deletes them: `useGristForm()` draws a form, and
the SDK reads and writes a cell.

How each component is used is in the catalog:
[`widgets/_shared/grist/`](https://github.com/ArthurBlanchon/grist-widget-sdk/tree/main/widgets/_shared/grist)
is its source, and the Record editor, the Kanban board and the Gantt chart
use most of it.

When a component is missing, or one can't do what your widget needs, build it
in `src/app/` on the same components and
[open an issue](https://github.com/ArthurBlanchon/grist-widget-sdk/issues/new?template=improvement.yml)
titled `Component: <what it is>`, saying what was missing and what you built:
that is how it joins the library. Report a fault in a component the same way.

### The heart of a widget [#the-heart-of-a-widget]

Every widget has the same page: a header, settings, a form for a row, and
what it says when Grist refuses a change, when there is no row, or when the
document is open read-only. `WidgetFrame` is that page. What makes a widget a
board, a chart or a calendar is its heart, a component that gets the rows and
what it can do with them. What it gets, and what is left to it, is written
under the imports of `src/components/grist/frame.tsx`: read it first, and have
an agent read it first.

[Your first widget](/docs/quickstart#4-write-its-heart) writes a board. This
one is a chart, and it is the whole of `src/app/App.tsx`:

```tsx no-check
import { defineGristWidget } from "grist-widget-sdk"
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"

import { NotCounted, WidgetFrame, type Heart } from "@/components/grist/frame"
import { choice, defineSettings } from "@/components/grist/settings"
import { settingsView } from "@/components/grist/settings-view"
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart"

export const widget = defineGristWidget({
  title: "My Widget",
  description: "The hours of each person, or of each status.",
  requiredAccess: "full",
})
export const settings = defineSettings({
  by: choice({ label: "Group by", of: ["Owner", "Status"], default: "Owner" }),
})
export const Settings = settingsView(settings)

// It only shows: no form.
export default function App() {
  return <WidgetFrame title={widget.metadata.title} settings={settings} heart={Totals} />
}

function Totals({ rows, columns, text, options }: Heart<typeof settings.all>) {
  const totals = new Map<string, number>()
  for (const row of rows) {
    const name = text(row, options.by) || "None"
    // A hidden cell isn't a zero: <NotCounted> names the rows left out.
    if (row.Hours !== null) totals.set(name, (totals.get(name) ?? 0) + row.Hours)
  }
  return (
    <>
      <NotCounted rows={rows} columns={["Hours"]} />
      <ChartContainer
        config={{
          total: {
            label: columns.get("Hours")?.label,
            color: "var(--chart-1)",
          },
        }}
        className="aspect-auto min-h-0 w-full flex-1"
      >
        <BarChart data={[...totals].map(([name, total]) => ({ name, total }))}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="name" />
          <YAxis width={40} />
          <ChartTooltip content={<ChartTooltipContent />} />
          <Bar dataKey="total" fill="var(--color-total)" radius={4} isAnimationActive={false} />
        </BarChart>
      </ChartContainer>
    </>
  )
}
```

The chart is [shadcn's](https://ui.shadcn.com/docs/components/chart), as it
comes. Another component, shadcn's or one published for it, goes in a heart
the same way: `pnpm exec shadcn add <name or address>` writes it into
`src/components/`.

### A widget's settings [#a-widgets-settings]

A widget lists its settings, and exports the view made from the list. The
view draws them, saves them, refuses what a setting doesn't take beside it,
locks them in a document open read-only, and puts each back to its default:

```ts title="src/app/App.tsx"
import { choice, defineSettings, formFields, number } from "@/components/grist/settings"
import { settingsView } from "@/components/grist/settings-view"

export const settings = defineSettings(messages, {
  defaultScale: choice({ label: "defaultScale", of: ["daily", "weekly", "monthly"], default: "weekly" }),
  limit: number({ label: "limit", hint: "limitHint", whole: true, min: 1 }),
  form: formFields({ label: "formTitle" }),
})
export const Settings = settingsView(settings)

// In the App:
const { defaultScale, limit } = settings.read(w.widgetOptions)
```

- **Each key is the option's name** in people's documents: keep it once the
  widget is out. `read()` always gives a value the setting takes, its default
  when the document holds none, or one this version doesn't know, which stays
  there.
- **Every word is a key of the widget's messages**, a choice's values too: a
  missing one fails the typecheck.
- The settings are `choice`, `onOff`, `number`, `text`, `colour`, `list`
  (items to put in order and to show or hide, each with a number, a colour or
  a switch) and `formFields` (a form's fields: which are shown, required or
  read-only, and their order).

## The bundled deploy pipeline [#the-bundled-deploy-pipeline]

Every scaffolded repo ships its own `.github/workflows/deploy.yml`, two
channels from one workflow. It refuses a repository named
`<owner>.github.io`: that one is the account's own Pages site, served at the
domain's root, and the widget's root page would replace its home page. Give
the widget a repository of its own.

- **Push to `main`** → the release channel: an immutable `/<repo>/v<version>/`
  plus a mutable `/<repo>/latest/` (and the same build at the repo's Pages
  root). Re-pushing `main` without bumping `package.json`'s version is a
  no-op — it only rebuilds when a new `v<version>` doesn't exist yet:
  `pnpm release <patch|minor|major>` at `origin/dev` makes the bump and the
  changelog entry, as a pull request into `dev`
  ([Releasing a widget](/docs/cli/releasing)).
- **Push to `dev`** → the dev channel: a mutable `/<repo>/dev/`, for live
  review inside Grist as you iterate.

Every channel also serves `grist-widget.json`, the widget's Grist manifest
(see [`manifest`](#manifest--the-widgets-grist-manifest)), which the build job
writes after `vite build`.

The deploy logic is the `grist-widget-deploy` command of `create-grist-widget`,
a devDependency of every scaffold: fixes to it arrive as dependency updates,
with no file to copy.

It builds in a job with a read-only token, and publishes in a separate job
that installs with `--ignore-scripts` and runs only `grist-widget-deploy`, at
the version the lockfile pins. So dependency code (Vite, its plugins,
anything they pull in) never runs next to the token that can push to your
repo and its `gh-pages` branch.

A "Use this template" copy is named after its repository by its first
release, which commits the rename to `main`: `package.json`'s name, the
README and CHANGELOG headings and the page titles. That release still
carries the template's name; the next one carries yours.

If you scaffolded via ["Use this template"](https://github.com/ArthurBlanchon/grist-widget-template/generate)
with **Include all branches** checked, GitHub Pages is already pointed at
the copied `gh-pages` branch — nothing else to configure. Scaffolding a
fresh, non-template repo yourself needs two one-time steps instead:

1. **Settings → Pages → Source: Deploy from a branch → `gh-pages` → `/`**
   (the workflow creates the `gh-pages` branch itself, but Pages has to be
   pointed at it once — left on `main`, you'd see a blank page with a 404
   for `/src/main.tsx` even though the workflow reports success).
2. **Settings → Actions → General → Workflow permissions → Read and write
   permissions.**

After the first release, whichever way you scaffolded, protect the
repository with one command. Not before: the first release itself commits to
`main` and moves `dev` to it, which the rules would block.

```bash
pnpm exec create-grist-widget protect --dry-run   # what it would change
pnpm exec create-grist-widget protect
```

It uses your [GitHub CLI](https://cli.github.com) (`gh auth login` first)
and only adds what is missing:

- **The rulesets in `.github/rulesets/`**, which "Use this template" doesn't
  copy:
  - **`main`:** a pull request and the `check` and `release` statuses from `ci.yml`, no
    force push, no deletion. A change then reaches `main` only through a
    green pull request.
  - **`dev`:** no force push, no deletion. The version bump before a release
    is pushed straight to `dev`, so no pull-request rule there.
  - **`tags`:** no tag moved or deleted.

  A ruleset that already exists under the same name is left as it is. Each
  file can also be imported by hand: Settings → Rules → Rulesets → New
  ruleset → Import a ruleset.
- **Private vulnerability reporting**, turned on.
- **GitHub Pages from `gh-pages`**: turned on if it is off (a copy with all
  branches has it already); if Pages serves another branch, it says so and
  leaves it.

The deploy workflow can't apply these itself: creating a ruleset takes the
repository's Administration permission, which a workflow's token never has.
It checks them instead. The first release opens an issue, "Protect this
repository", with the command, and every release warns in its summary while
the `main`, `dev` or `tags` ruleset is missing.

An AI agent working on the repo acts through your account, so the rules
can't tell it from you: they guarantee nothing red reaches `main`, whoever
merges.

### Pull request checks and dependency updates [#pull-request-checks-and-dependency-updates]

Two more files keep the repo current without any setup:

- `.github/workflows/ci.yml` runs `pnpm lint`, `pnpm test` and `pnpm build`
  on every pull request. `deploy.yml` only builds, and only after a push.
- `.github/dependabot.yml` opens weekly update pull requests, against `dev`,
  for your npm dependencies and the workflows' GitHub Actions.
- `.github/workflows/sdk-update.yml` opens an issue when a new
  `grist-widget-sdk` is out, at least 7 days old, tried on `dev`'s code.
  `pnpm exec create-grist-widget update` then opens its pull request.

[Upgrading a widget](/docs/cli/upgrading) covers the update loop, and how to
pick up template changes in a widget scaffolded earlier.

## Hand-rolled (no template) [#hand-rolled-no-template]

If you want the bare minimum instead of the CLI:

```bash
mkdir my-widget && cd my-widget
pnpm init
pnpm add react react-dom grist-widget-sdk
pnpm add -D typescript @types/react @types/react-dom vite @vitejs/plugin-react
```

Then create `index.html` (with the plugin-api script tag), `src/main.tsx`
(React root), and `src/App.tsx` (your widget) — see the
[SDK page](/docs/sdk) for the smallest possible code, or a
[catalog widget](/widgets/) for a working one. The template path saves about ten minutes of boilerplate and one
or two configuration gotchas, but the SDK works fine without it.