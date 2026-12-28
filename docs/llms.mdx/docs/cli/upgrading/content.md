# Upgrading a widget (/docs/cli/upgrading)

A scaffold is a copy. Once `npm create grist-widget` has run, the widget repo
is yours and nothing in it changes by itself. What can need updating falls into
four groups:

| What | Examples | How it gets updated |
| --- | --- | --- |
| The SDK | `grist-widget-sdk`, `create-grist-widget` (the deploy command) | [`create-grist-widget update`](#sdk-updates): one pull request into `dev` |
| Other dependencies and workflow actions | React, Vite, `actions/checkout` | [Dependabot pull requests](#dependency-updates), on `dev` |
| Compiler settings | what `tsconfig.app.json` and `tsconfig.node.json` extend from `grist-widget-sdk` | With `grist-widget-sdk`'s own updates |
| [The template's files](#the-templates-files) | `src/main.tsx`, `.github/workflows/*.yml`, `vite.config.ts`, `oxlint.config.ts` | [`create-grist-widget upgrade`](#template-changes), on `dev` |
| Your widget | `src/app/`, `src/components/grist/`, `src/components/ui/`, `src/index.css`, and everything else you add | Never touched, except the [renamed SDK names](#renamed-sdk-names) `upgrade` rewrites |

## SDK updates [#sdk-updates]

`grist-widget-sdk` and `create-grist-widget` always share a version number,
and a new one usually brings template changes. So they move with one
command, at `origin/dev`:

```bash
git switch dev && git pull
pnpm exec create-grist-widget update
```

It takes the newest release that is at least 7 days old, not deprecated and
no higher than npm's `latest`. On a branch `update/create-grist-widget-<version>`,
it installs exactly that version of both packages and commits, runs that
release's [`upgrade`](#template-changes) and commits again. Then it pushes
the branch and opens one pull request into `dev` (with the `gh` CLI),
listing what is left to change by hand.

It never adds a `minimumReleaseAgeExclude` entry. If a step fails, it puts
`dev` back as it was and drops the branch. Its options:

- `--dry-run` says what it would take, and changes nothing;
- `--no-pr` stops after the commits;
- `--branch <name>` names the branch;
- `--min-age-days <n>` makes the wait longer than 7 days, never shorter:
  the wait is what keeps a compromised release from reaching the widget.

The pull request changes `.github/workflows/`, so pushing it needs a token
with the `workflow` scope.

The daily `.github/workflows/sdk-update.yml` tells you when to run it. In a
read-only job, it runs `update --try` on `dev`'s code (the same commits, kept
local), then `typecheck`, `lint` and the tests. It opens or updates one issue
with the result, and closes it once `dev` is on that release or newer. An
issue you close stays closed until the next release.

GitHub runs scheduled workflows, and Dependabot reads its configuration,
from the default branch, `main`. In a widget that gets `sdk-update.yml` from
`upgrade`, the daily issue starts, and Dependabot's pull requests for the
two packages stop, once that change is released to `main`.
That text comes from running a just-published package: read it as data.
Dependabot leaves these two packages alone, its security updates included,
so that issue, with Dependabot's alerts, is their notice. GitHub turns off a
public repository's scheduled workflows after 60 days without activity:
turn it back on in the Actions tab when it says so.

## Dependency updates [#dependency-updates]

Every scaffold ships `.github/dependabot.yml`, which opens weekly pull requests
against `dev`:

- one grouping every other minor and patch bump,
- one per other major version (Vite and `@vitejs/*` majors together, since
  `@vitejs/plugin-react` only builds against its own Vite major),
- one for the GitHub Actions your workflows use.

A version is only proposed once it is a week old, which leaves time for a
broken or compromised release to be pulled. Each pull request runs
`.github/workflows/ci.yml` (`pnpm lint`, `pnpm test`, `pnpm build`), so you
know before merging whether the update breaks the widget.

Updates then follow the same loop as your own changes:

<Steps>
<Step>
**Merge the green pull request into `dev`.** The live preview at `/dev/`
redeploys and self-reloads inside your open Grist document, so you can check
the update against real data.
</Step>

<Step>
**Release it**: [`pnpm release <patch|minor|major>`](/docs/cli/releasing)
at `origin/dev` opens the version bump as a pull request into `dev`. Merge
it, then open the pull request from `dev` into `main` and merge that one.
Without the version bump nothing is published.
</Step>
</Steps>

A few things to know:

- **`grist-widget-sdk` is still 0.x**, where a minor bump (0.3 → 0.4) may
  break things: read the
  [SDK changelog](https://github.com/ArthurBlanchon/grist-widget-sdk/blob/main/packages/core/CHANGELOG.md)
  before you release its update.
- **Security updates target `main`.** GitHub ignores `target-branch` for
  them. After merging one, merge `main` back into `dev` (`git switch dev && git merge main`)
  and release it with your next version bump.
- **Keep `dev`.** It is the permanent preview branch, and while it doesn't
  exist Dependabot reports an error instead of opening pull requests.
- If you commit `pnpm-lock.yaml`, Dependabot updates it along with
  `package.json`.

## The template's files [#the-templates-files]

The scaffold writes these and keeps them identical in every widget, so leave
them as they are: [`upgrade`](#template-changes) rewrites them.

- `src/main.tsx`, `src/vite-env.d.ts`, `src/components/theme-provider.tsx`,
  `src/lib/utils.ts`
- `.github/workflows/deploy.yml`, `.github/workflows/ci.yml`,
  `.github/workflows/sdk-update.yml`, `.github/dependabot.yml`, and the
  rulesets `protect` applies:
  `.github/rulesets/main.json`, `.github/rulesets/dev.json`,
  `.github/rulesets/tags.json`
- `vite.config.ts`, `tsconfig.json`, `oxlint.config.ts`, `.prettierrc`,
  `.prettierignore`
- `AGENTS.md`, `CLAUDE.md`

Everything else is your widget's. Its code lives in `src/app/`, whose
`App.tsx` the template's `src/main.tsx` imports as the
[entry module](/docs/sdk/api/app#the-entry-module): a default export, the
widget, and its declaration, `widget` from `defineGristWidget()` (or
`GRIST_OPTIONS`, in a widget made before it), defined there or re-exported
from a file of its own. What the widget customises in the wiring is an export
of that file too (`Alerts`, `LocalDevPage`, `ReleasePage`), never an edit of
`src/main.tsx`. Put the widget's other files next to it, tests included: the smoke test,
`src/app/App.smoke.test.tsx`, is yours to extend, say with a `vi.mock` for a
browser API jsdom lacks. The catalog's Grist components are in
`src/components/grist/` and `src/lib/grist/`: `shadcn add` writes
[the current ones](/docs/cli#the-catalogs-components) over them, when you ask.
shadcn primitives stay in `src/components/ui/`,
where `shadcn add` writes them, the theme in `src/index.css`, and shadcn's
configuration in `components.json`, with any registry you add to it. A
widget made since the template moved to Base UI has the `base-nova` style
there; an older one keeps Radix (`radix-nova`) until you change the style and
run `shadcn add --overwrite` for its components. Then each `asChild` becomes
`render`, and a `Button` that submits a form needs `type="submit"`: Base UI's
is `type="button"` unless told.
`tsconfig.app.json` and `tsconfig.node.json` take their compiler settings from
`grist-widget-sdk` and keep the widget's own paths and types.

## Template changes [#template-changes]

Fixes to the deploy pipeline, the build configuration or the wiring in
`src/main.tsx` reach a widget through `create-grist-widget upgrade`. It
rewrites the template's files to the copies of the `create-grist-widget`
version your widget depends on, and leaves the widget's own files alone.

<Steps>
<Step>
**Update `create-grist-widget`** on `dev`: [`create-grist-widget update`](#sdk-updates)
does it, with the next step, in one pull request. By hand, run
`pnpm add grist-widget-sdk@<version>` and
`pnpm add -D create-grist-widget@<version>`, and commit. Take a version at
least 7 days old, as `update` does: a compromised release is usually found and
pulled before then, and pnpm doesn't wait for a version it is given.
`pnpm update` stops before the next minor version.
</Step>

<Step>
**Run the upgrade** on `dev`, with nothing uncommitted:

```bash
pnpm exec create-grist-widget upgrade
pnpm install
pnpm typecheck && pnpm lint && pnpm test
git diff
```

`pnpm exec` runs the version your widget depends on. `upgrade` refuses to run on `main`, with
uncommitted changes, or on a widget [still in `src/App.tsx`](#widgets-scaffolded-before-srcapp).
It also refuses to overwrite something of the widget's own:

- **a `src/main.tsx` the widget changed:** it knows every `src/main.tsx` the
  template has shipped (formatting aside). Move what you added into
  `src/app/App.tsx` (an `Alerts`, `LocalDevPage` or `ReleasePage` export, a
  provider inside `App`, a `lazy()` App), restore the template's file, and
  run it again;
- **a file of the widget's at a path a newer template starts using:** move
  it into `src/app/`, which no template writes to.

`upgrade --force` overwrites them anyway.
</Step>

<Step>
**Commit and push `dev`**, check the `/dev/` preview inside Grist, then
release as usual.
</Step>
</Steps>

What `upgrade` changes:

- **[The template's files](#the-templates-files)**, each rewritten to this
  version's copy, or added if missing.
- **Files earlier templates wrote and the current one doesn't**, such as
  `scripts/deploy.mjs` or the old landing-page components, are deleted. If one
  of your files still refers to one, `upgrade` keeps it and says which file
  does.
- **`tsconfig.app.json` and `tsconfig.node.json`**, if one doesn't extend
  `grist-widget-sdk`'s settings yet, are switched to the template's, keeping
  the `types` yours listed. Once they extend the SDK's, they're left alone.
- **`package.json`**: the template's scripts replace yours of the same name.
  Each template dependency is added if missing, or raised to the template's
  version if your range allows older ones; none is lowered or removed. What
  only the template's shadcn components import (`@base-ui/react`) is added
  only when `components.json` has a Base UI style: yours stay as they are.
  `createGristWidgetVersion` records the version you upgraded to.
- **`pnpm-workspace.yaml`**: `minimumReleaseAgeExclude` entries for versions
  now old enough for pnpm's age check are removed. `upgrade` asks the npm
  registry when they were published, and keeps an entry it can't check.
- **[Renamed SDK names](#renamed-sdk-names)** in your code under `src/`,
  rewritten where the replacement means the same; the others are listed.

A template change that needs more, say in `index.html` (which is your
widget's), says so in the
[create-grist-widget changelog](https://github.com/ArthurBlanchon/grist-widget-sdk/blob/main/packages/create-grist-widget/CHANGELOG.md),
under "Existing widgets can…". `upgrade` prints the link.

### Renamed SDK names [#renamed-sdk-names]

`grist-widget-sdk` 0.7 removed the names below. `upgrade` rewrites your code
under `src/` (the template's files aside) where the replacement means the
same:

| Before | After |
| --- | --- |
| `useGristContext()` | `useGrist()` |
| `w.isReady`, `!w.isReady` | `w.status === "ready"`, `w.status !== "ready"` |
| `fetchTable(tableId)` | `fetchRows(tableId, { columnar: true })` |
| `import { gristAddColumnAction, … } from "grist-widget-sdk"` | `… from "grist-widget-sdk/actions"` |

It only rewrites files that import `grist-widget-sdk`, and not comments.
What it can't rewrite safely it lists by file and line, to change by hand:
`isAvailable` (read `status`), a flag taken out by destructuring
(`const { isReady } = w`), `fetchTable()` called with options, `useGrist(options)`
(declare the options with `defineGristWidget()` and call `widget.useGrist()`),
`useGristSchema()` given connection options, and `renderWithGrist(ui)`
without `widget` (in any file importing the SDK, test files included).
It also lists the names taken out of the public API since, with what to do:

| Name | Instead |
| --- | --- |
| `useWidgetMetadata(…)` (deprecated: still works, and warns once) | Remove the call: `mountGristWidget()` sets the page's title and meta tags from the declaration |
| `entryProps` (`grist-widget-sdk/app`) | Pass the entry module to `mountGristWidget(entry)` or `smokeTestWidget(entry)` |
| `resolveMappings` (`grist-widget-sdk/emulator`) | Read the widget's mappings with `w.mappings` |
| `enrichEmulatorColumnMetadata` (`grist-widget-sdk/emulator`) | Nothing: `createGristEmulator()` completes each column's metadata |
| `extractGristAttachmentId`, `extractGristAttachmentIdsFromCell`, `gristAttachmentCellValue`, `gristAttachmentCellValues`, `mergeGristAttachmentCellValue`, `GristEncodedAttachmentList` | An Attachments cell holds the list of its files' ids: read it in `w.mappedRecord` or a row's `cells`, and give the list, `[...Photos, firstId]`, to `w.updateRecord` or `w.table`. In `applyActions` alone, write `["L", ...ids]`: a bare list would be stored as an error |
| `fetchTableRows(tableId)`, `fetchSelectedTable()`, `tableDataToRows(…)`, `GristRowRecord`, `FetchRowsOptions` | `fetchRows(tableId)`, `fetchRows()`: each row is a `GristRow`, `{ id, cells }` |
| `checkGristCell`, `decodeGristValue`, `isGristCellError`, `cellText`, and the types `GristCellCheck`, `GristDecodedValue`, `GristEncodedError` | [`readGristCell`](/docs/sdk/api/helpers#cells) says what a cell holds, `gristCellValue` its value, `gristCellText` its text |
| `encodeGristCell`, `encodeGristValue` | Give the value to `w.updateRecord` or `w.table`, which store it for its column's type |
| `mapBack(…)`, in a file that calls `applyActions` | Give what it returns to `w.table`: `applyActions` would store a list as an error |

`pnpm typecheck` afterwards checks the result.

### Widgets declared with `GRIST_OPTIONS` [#widgets-declared-with-grist_options]

A widget made before `create-grist-widget` 0.5.0 exports `GRIST_OPTIONS` (and
`WIDGET_METADATA`) from `src/app/App.tsx`. It needs nothing: the 0.5.0
`src/main.tsx` and smoke test read either form. To get `widget.useGrist()`
typed with no generics, and `updateRecord` / `addRecord` typed, replace them
with one declaration, when convenient:

```ts
export const widget = defineGristWidget({ ...GRIST_OPTIONS, ...WIDGET_METADATA })
```

then use `widget.useGrist()` where the widget called `useGrist<…>()`.

### Widgets without `create-grist-widget` in their dependencies [#widgets-without-create-grist-widget-in-their-dependencies]

Widgets scaffolded before the deploy command shipped in `create-grist-widget`
have a `scripts/deploy.mjs` instead, and some have no Dependabot config or
`ci.yml`. Add the dependency on `dev`, then upgrade as above: `upgrade` writes
the current workflows and Dependabot config, and deletes `scripts/deploy.mjs`.

```bash
git switch dev
pnpm add -D create-grist-widget
git commit -am "chore: depend on create-grist-widget"
```

pnpm picks the newest version that is at least a day old. `ci.yml` runs
`pnpm lint`, `pnpm test` and `pnpm build`, so run all three after the
upgrade: a widget from an older scaffold may need a fix, or a `test` script,
before its first pull request can go green.

### Widgets scaffolded before `src/app/` [#widgets-scaffolded-before-srcapp]

Widgets used to live in `src/App.tsx`, next to the template's files, and
`upgrade` refuses to run until yours is in `src/app/`. Move it, with its
tests, on `dev`:

```bash
git switch dev
mkdir -p src/app
git mv src/App*.tsx src/app/   # App.tsx, App.test.tsx, App.smoke.test.tsx
# What they imported from src/ now goes through the @/ alias (src/ itself),
# except the tests' own import of ./App:
sed -E -i.bak -e 's#(from|import) "\./#\1 "@/#' -e 's#"@/App"#"./App"#' src/app/App*.tsx
rm src/app/*.bak
```

If `GRIST_OPTIONS` lives in a file of its own, such as `src/grist-options.ts`,
re-export it from `src/app/App.tsx`:
`export { GRIST_OPTIONS } from "@/grist-options"`. Commit, then
[upgrade](#template-changes): it rewrites `src/main.tsx` to import
`./app/App`, and `pnpm typecheck` lists any import left to fix.

The widget's other files can stay where they are. Move them into `src/app/`
whenever convenient, so the next template change can't collide with them.