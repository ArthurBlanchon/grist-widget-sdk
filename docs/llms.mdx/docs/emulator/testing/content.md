# Test a widget (/docs/emulator/testing)

The SDK ships an **emulator** under `grist-widget-sdk/emulator` that recreates the plugin API in-process. Used through `renderWithGrist(<App />, { widget, rows })`, the widget takes its real code path inside Vitest, with no browser and no Grist document.

## Quick start [#quick-start]

```ts
import { expect, it } from "vitest"
import { fireEvent, renderWithGrist, screen, waitFor } from "grist-widget-sdk/emulator/testing"
import App, { widget } from "./App"

it("marks the selected task done", async () => {
  const { emulator } = renderWithGrist(<App />, { widget, rows: [{ Title: "Ship", Done: false }] })
  fireEvent.click(await screen.findByRole("checkbox"))
  await waitFor(() => expect(emulator.state.tables.get("Table1")!.rows[0]).toMatchObject({ Done: true }))
})
```

With `widget` (the declaration from `defineGristWidget()`),
`renderWithGrist` runs the widget as `mountGristWidget()` does inside Grist
(provider, boundary, alerts), against one table, `Table1`, with a column per
declared column, every one mapped, and the access the widget asks for. `rows`
are under the declared names, as `mappedRecord` gives them (a day, a
`string[]`); the first is selected. Without `widget`, it renders `ui` as
given against `emulator: { document }` (a preset by default), for tests that
set up the document and mappings themselves. `readOnly: true` opens the
document read-only, as for a viewer: `w.readOnly` is `true`, and writes fail
as they do in Grist.

`renderWithGrist`:

- Reuses `@testing-library/react` (`render(ui, options)` semantics): the widget has it installed, version 14 or newer, as the template does.
- Mounts the emulator behind `window.grist` exactly once.
- Cleans up the singletons on `unmount`.

## Smoke test [#smoke-test]

Every scaffolded widget ships `src/app/App.smoke.test.tsx`, a test that asks
nothing of what the widget shows:

```tsx no-check
import { it } from "vitest"
import { smokeTestWidget } from "grist-widget-sdk/emulator/testing"
import * as entry from "./App"
import { document } from "./document"

it("renders inside Grist", () => smokeTestWidget(entry, { document }))
```

It takes the entry module as [`mountGristWidget()`](/docs/sdk/api/app#the-entry-module)
does. `smokeTestWidget({ App, widget })` works too.

`smokeTestWidget()` mounts the widget the way
[`mountGristWidget()`](/docs/sdk/api/app) does inside Grist, on the tables of
`document`. Without one, the emulated document has one table, with a column
for each column the widget declares (typed after the first type it accepts)
and a row of sample values, every one mapped. The widget gets the access it
requests, and the test waits until it renders past `GristBoundary`. It:

- resolves once the widget has rendered something;
- rejects with the widget's own error if it throws while rendering;
- rejects with what the page showed instead (a connecting or mapping screen)
  if the widget never gets there within `timeout` (10 s by default).

An error the widget leaves unhandled, such as a rejected promise in an
effect, fails the run too: Vitest reports it.

Since it says nothing of the widget's page, the test stays valid as the widget
changes, and each SDK release can improve it. `ci.yml` runs it on every pull
request, so an SDK update that breaks the widget turns that pull request red
before it's merged.

### `installJsdomStubs()` [#installjsdomstubs]

jsdom has no `ResizeObserver` or `window.matchMedia`, which charts,
virtualized lists and theme code use. `smokeTestWidget()` installs inert
stand-ins for whichever is missing. For your other tests, call
`installJsdomStubs()` at the top of the test file or in a Vitest setup file.
A mock of your own stays in place.

## Volume [#volume]

`expectVolume()` renders the widget on 5,000 rows and holds it to a budget
of 3,000 DOM nodes: a widget that draws every row fails it, a widget that
draws a window of them, or pages, passes.

```tsx no-check
import { it } from "vitest"
import { expectVolume, VOLUME_TIMEOUT_MS } from "grist-widget-sdk/emulator/testing"
import App, { widget } from "./App"
import { demo } from "./demo"

it("renders 5,000 rows within the DOM budget", () => expectVolume(<App />, widget, demo), VOLUME_TIMEOUT_MS)
```

The rows are the widget's own [demo data](/docs/sdk/api/types#demo-data): its table
repeated to 5,000 rows, in a document built as the demo's is, with its
mapping, its other tables and its references. The test waits until the
widget has rendered and the page has stopped changing, then counts. It:

- resolves to the number of DOM nodes when it is at most `VOLUME_NODES` (3,000);
- rejects with the count when it is over;
- rejects if the widget throws, or never renders within the timeout, and
  names the screen the page showed instead.

Give the test `VOLUME_TIMEOUT_MS` (60 s): a widget over the budget takes long
to render. Two options cover the cases the demo data doesn't:

| Option | For |
| --- | --- |
| `unique: ["Group"]` | A widget that groups rows: these columns get a distinct value on every row, its worst case. |
| `widgetOptions: { … }` | A widget whose volume depends on a setting (a scale, a view). |

It counts once the page has stopped changing for half a second, and knows
only the SDK's waiting screens. A widget that shows a loading screen of its
own for longer is counted on that screen: wait for its rows first, in a
test of your own.

## Configuration [#configuration]

```ts
renderWithGrist(<App />, {
  widget,
  // anything from RenderOptions (container, wrapper, etc.) is accepted
  emulator: {
    document: presets.contacts(),  // or your own GristReplicaDocument
    transport: { kind: "inline" }, // default
  },
})
```

Pass `widget` (the declaration, as in the first example) whenever the
component under test calls `useGrist()`: `renderWithGrist` then renders it
in the provider `mountGristWidget()` renders inside Grist. Without `widget`
it renders `ui` as it is, so `useGrist()` throws unless `ui` brings its own
`<GristWidgetProvider>`.

You can also bring your own emulator instance:

```ts
const emulator = createGristEmulator({ document: presets.blank() })
renderWithGrist(<App />, { widget, existing: emulator })
```

## Document fixtures [#document-fixtures]

The emulator only accepts a complete `GristReplicaDocument`. Three preset shortcuts are available, or build your own:

```ts
import { presets } from "grist-widget-sdk/emulator/testing"

presets.blank()      // one empty Table1
presets.todoList()   // Tasks table with sample rows
presets.contacts()   // Contacts table with multiple types
```

A table without a row shows as empty a second after the widget is ready, as in a real Grist, where no row at first may be rows still to come. A test of an empty table waits longer than Testing Library's default second: `await screen.findByText(/No rows yet/, {}, { timeout: 3000 })`.

Custom fixtures live in your test repo:

```ts
import type { GristReplicaDocument } from "grist-widget-sdk"

export const fixture: GristReplicaDocument = {
  generatedAt: "2026-01-01T00:00:00Z",
  tables: {
    Tasks: {
      columns: { Title: { type: "Text" }, Done: { type: "Bool" } },
      rows: [
        { id: 1, Title: "Buy milk", Done: false },
        { id: 2, Title: "Walk dog", Done: true },
      ],
    },
  },
}
```

Validate fixtures with `parseDocument` (Zod-backed) if they come from disk:

```ts
import { parseDocument } from "grist-widget-sdk/emulator"
const doc = parseDocument(JSON.parse(json))
```

## Mutating data in tests [#mutating-data-in-tests]

The emulator gives you imperative mutators:

```ts
emulator.mutate.addRow("Tasks", { Title: "Pay bills" })
emulator.mutate.updateRow("Tasks", 1, { Done: true })
emulator.mutate.removeRow("Tasks", 2)

emulator.cursor.select("Tasks", 1)            // moves the cursor
emulator.cursor.selectNewRow()                // sets mode: "new-row"
emulator.cursor.clear()                       // mode: "empty"

emulator.options.set({ theme: "dark" })       // widget options
emulator.theme.set("dark")                    // host theme
```

After each call, React state updates automatically through the normal subscription path.

## Custom matchers [#custom-matchers]

```tsx
import { createGristEmulator, presets } from "grist-widget-sdk/emulator"
import { actionsOf, eventsOf, waitForEvent } from "grist-widget-sdk/emulator/testing"

const emulator = createGristEmulator({ document: presets.todoList() })

// Wait for the *next* bus event of a kind (ignores history: start the waiter first)
const optionsSaved = waitForEvent(emulator, "options")
await emulator.setOptions({ color: "blue" })
await optionsSaved

// Every user action the widget sent, and every event, in order
emulator.apply([["UpdateRecord", "Tasks", 1, { done: true }]])
console.log(actionsOf(emulator)) // [["UpdateRecord", "Tasks", 1, { done: true }]]
console.log(eventsOf(emulator).map((event) => event.type)) // ["options-change", "user-action", "data-change"]
emulator.dispose()
```

### `useGristSchema` snapshots [#usegristschema-snapshots]

The SDK test suite snapshots `useGristSchema()` output for `presets.blank()`,
`presets.todoList()`, and `presets.contacts()` across `schema-only`,
`schema+samples`, and `schema+data`. Intentional replica changes require updating
snapshots: `pnpm --filter grist-widget-sdk test -- -u use-grist-schema.snapshot`.

## Component-level testing patterns [#component-level-testing-patterns]

### Hooks in isolation [#hooks-in-isolation]

When the unit under test is a hook, render a probe component:

```tsx no-check
function Probe({ onResult }: { onResult: (w: ReturnType<typeof useGrist>) => void }) {
  const w = useGrist()
  React.useEffect(() => onResult(w), [w])
  return null
}

renderWithGrist(<Probe onResult={spy} />, { widget, emulator: {...} })
```

### Live mutations [#live-mutations]

```ts
emulator.mutate.updateRow("Tasks", 1, { Title: "Renamed" })
expect(await findByText("Renamed")).toBeInTheDocument()
```

### Action assertions [#action-assertions]

```ts
fireEvent.click(getByRole("button", { name: /save/i }))
await waitFor(() => {
  expect(actionsOf(emulator)).toContainEqual(["UpdateRecord", "Tasks", 1, expect.any(Object)])
})
```

## Beyond tests [#beyond-tests]

The emulator is for tests. To see a widget run, use a real Grist: `pnpm demo`
on your machine, or the widget's demo page in the browser (see
[Emulator](/docs/emulator)). See [Emulator API](/docs/emulator/api) for
`createGristEmulator` itself.