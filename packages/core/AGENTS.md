# Agent guide: `grist-widget-sdk` (`packages/core`)

The SDK, the app chrome (`grist-widget-sdk/app`), the user-action builders
(`/actions`), the kit (`/kit`, from `widgets/_shared/`) and the emulator
(`/emulator`, `/emulator/testing`). Read
[`docs/architecture.md`](../../docs/architecture.md) first: its design
rules decide whether a change to the public surface is accepted.

## Rules

- **The public surface is the entry points.** They are `src/sdk/index.ts`,
  `src/app/index.ts`, `src/actions/index.ts`, `src/emulator/index.ts`,
  `src/emulator/testing/index.ts` and, for the kit,
  `widgets/_shared/kit.ts`, `widgets/_shared/kit-settings.ts` and the
  `widgets/_shared/ui/` files that `tsup.kit.config.ts` lists; nothing else is public. A change to a
  public name or type is reviewed through the API report.
- **A change to the public API comes with:**
  - the API report regenerated: `build`, then `api:report`, and the
    `api/` files committed;
  - the list in `tests/sdk/public-api.test.ts`;
  - its docs page under `apps/www/content/docs/`;
  - a changeset.
- **Every `useGrist()` member has a contract test** in
  `tests/contract/use-grist.contract.test.tsx`. The first test there fails
  when a member exists without its block.
- **The emulator follows Grist.** A behaviour change in the runtime is
  mirrored in the emulator, never papered over with a test-only shim.
  Writes go through `mapBack`, in both. A real Grist's recorded answers
  judge it (`tests/recording/`): a difference fixed leaves
  `differences.json`, and none joins it without its reason.
- **React 18 and 19.** `main`'s CI runs the tests on both
  (`core-react18`); a pull request runs React 19 only.
- **The size budget** (`size`, on `main`) and the render budget (`bench`)
  hold. A change that adds weight runs
  `node scripts/ci/size-budget.mjs templates/grist-widget-template-vite/dist`
  after building the template. Check `bench` before raising its baseline.
- **No new runtime dependency** without a decision record: a widget's
  runtime path stays small.

## Commands

| Intent | Command |
| --- | --- |
| Build | `pnpm --filter grist-widget-sdk build` |
| Test (unit, emulator, contract, docs snippets) | `pnpm --filter grist-widget-sdk test` |
| Type-check | `pnpm --filter grist-widget-sdk typecheck` |
| Lint | `pnpm --filter grist-widget-sdk lint` |
| Regenerate the API report (after `build`) | `pnpm --filter grist-widget-sdk api:report` |
| Render budget | `pnpm --filter grist-widget-sdk bench` |

## Path map

| Concept | Path |
| --- | --- |
| Root entry | `src/sdk/index.ts` |
| useGrist() and its result | `src/sdk/use-grist.ts` |
| The declaration | `src/sdk/define-widget.ts` |
| Runtime (store, ready, reads and writes) | `src/sdk/runtime/` |
| Provider and boundary | `src/sdk/components/` |
| App mount and chrome | `src/app/` |
| User-action builders | `src/actions/index.ts` |
| Emulator | `src/emulator/` |
| Test helpers (renderWithGrist, smokeTestWidget) | `src/emulator/testing/` |
| Contract tests | `tests/contract/` |
| Public names | `tests/sdk/public-api.test.ts` |
| API reports | `api/` |
| Changelog (generated) | `CHANGELOG.md` |
