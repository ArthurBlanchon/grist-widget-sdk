# SDK (/docs/sdk)

`grist-widget-sdk` wraps the Grist plugin API — the JavaScript bridge
between a custom widget iframe and a Grist document — into one hook, a
provider, and a boundary. New here? The [Overview](/docs) says what it does and when to use the
plugin API on its own.

Already have a scaffolded project ([Your first widget](/docs/quickstart))?
Its dependencies and plugin-api script tag are pre-wired — skip ahead to
[Hello world](#hello-world). This page is for adding the SDK to a project
you already have.

## Install [#install]

```bash
pnpm add grist-widget-sdk
# or
npm install grist-widget-sdk
# or
yarn add grist-widget-sdk
```

Peer dependencies:

```text
react       >=18
react-dom   >=18
```

## Load the Grist plugin API [#load-the-grist-plugin-api]

The SDK expects the **global `grist` object** at runtime. Add the script in
your app shell:

<Tabs items={["Plain HTML","Vite (index.html)","Next.js (app/layout.tsx)"]}>
<Tab value="Plain HTML">
```html
<script src="https://docs.getgrist.com/grist-plugin-api.js"></script>
```
</Tab>

<Tab value="Vite (index.html)">
```html
<!doctype html>
<html>
  <head>
    <script src="https://docs.getgrist.com/grist-plugin-api.js"></script>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```
</Tab>

<Tab value="Next.js (app/layout.tsx)">
```tsx no-check
import Script from "next/script"

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Script src="https://docs.getgrist.com/grist-plugin-api.js" />
        {children}
      </body>
    </html>
  )
}
```
</Tab>
</Tabs>

## Hello world [#hello-world]

A widget is a declaration and a component, in `src/app/App.tsx`:

```tsx
import { defineGristWidget } from "grist-widget-sdk"

export const widget = defineGristWidget({
  title: "Hello",
  requiredAccess: "read table",
})

export default function App() {
  const w = widget.useGrist()
  if (w.mode === "empty") return <p>Select a row.</p>
  if (w.mode === "new-row") return <p>Add the row in Grist.</p>
  return <p>Selected row #{w.record?.id}</p>
}
```

and one call mounts it, in `src/main.tsx`:

```tsx no-check
import { mountGristWidget } from "grist-widget-sdk/app"
import * as entry from "./app/App"

mountGristWidget(entry, { dev: import.meta.env.DEV })
```

That is everything you need to:

- wait for Grist to answer, and show a page when it is opened outside Grist;
- show a screen while access or columns are missing, with a retry;
- re-render on the selected row, in `empty`, `row` or `new-row` mode.

See [Mounting a widget](/docs/sdk/api/app) for what `mountGristWidget()`
renders, and the [Overview](/docs) for why use this package instead of
calling `grist` directly.

## What `useGrist()` returns [#what-usegrist-returns]

| Group | Properties |
| --- | --- |
| **Connection** | `status`, `error`, `reload()`, `theme` |
| **Selection and mapping** | `record`, `records`, `mode`, `currentTableId`, `mappings`, `columnMappingStatus`, `mappedRecord`, `resolveMappedColumnId`, `mapBack` |
| **Writes (records)** | `table`, `getTable(id)`, `actionStatus`, `actionError` |
| **Writes (schema)** | `applyActions(actions)` |
| **Reads** | `fetchRows`, `listTables`, `listColumns` |
| **Widget options** | `widgetOptions`, `setWidgetOptions`, `patchWidgetOptions` |
| **Linking** | `setCursorPosition`, `setLinkedRowSelection` |
| **Attachments / REST** | `getAttachmentUrl`, `fetchAttachmentBlob`, `uploadAttachment`, `fetchWithAuth` |

See the [API reference](/docs/sdk/api/use-grist) for every field.

## Asking for write access and declared columns [#asking-for-write-access-and-declared-columns]

In the widget configuration panel, the user maps these logical names
to real columns. You consume them via `w.mappedRecord` and
`w.updateRecord(...)` on writes — see [Declare and map columns](/docs/sdk/guide/column-mapping).

## Run a write [#run-a-write]

`w.updateRecord(...)` writes the selected row, `w.table.update([...])` many
rows as one action, and `w.applyActions([...])` changes the schema.
[Write data](/docs/sdk/guide/writing-data) explains each.

## Explore the rest of the SDK [#explore-the-rest-of-the-sdk]

<Cards>
<Card title="Singleton hook" description="A single useGrist() handles all Grist states to avoid race conditions and code drift." href="/docs/sdk/api/use-grist" />

<Card title="Robust handshake" description="Provider, boundary, and modes for clean errors and status management within your app." href="/docs/sdk/api/provider-boundary" />

<Card title="Plain values" description="Plain values typed from the declaration, and the cell behind each one." href="/docs/sdk/guide/reading-data" />

<Card title="Mapped columns" description="mappedRecord, updateRecord and addRecord under your own column names." href="/docs/sdk/guide/column-mapping" />

<Card title="The catalog" description="Widgets built with the SDK, each with its demo in a real Grist, and its spec, code and tests." href="/widgets/" />
</Cards>

## Guide contents [#guide-contents]

| Topic | What it covers |
| --- | --- |
| [Overview](/docs) | Why use this package instead of calling `grist` directly |
| [Declare and map columns](/docs/sdk/guide/column-mapping) | Naming the columns a widget needs, and reading and writing under those names |
| [Read data](/docs/sdk/guide/reading-data) | The section kept up to date, and other tables on demand |
| [Write data](/docs/sdk/guide/writing-data) | Under your names, any table, the schema |
| [Widget options](/docs/sdk/guide/widget-options) | Persisting per-section settings in Grist's own store |
| [Attachments & REST](/docs/sdk/guide/attachments-and-rest) | Attachment bytes, SQL, and the REST API via pre-authenticated fetch |
| [Widget linking & theme](/docs/sdk/guide/linking-and-theme) | Driving another widget's cursor; adopting the document theme |
| [Saved in the document](/docs/sdk/guide/saved-in-the-document) | What the browser refuses a widget Grist keeps in the document |
| [Typed reads](/docs/sdk/guide/typing) | Records typed from the declaration, and the cell behind each value |
| [Errors and alerts](/docs/sdk/guide/error-handling) | Where a widget's problems show |
| [Performance](/docs/sdk/guide/performance) | How `useGrist()` re-renders, and keeping large widgets fast |
| [Troubleshooting](/docs/sdk/guide/troubleshooting) | Symptom-first fixes |

See the [API reference](/docs/sdk/api) for every exported symbol, and the
[Replica document](/docs/sdk/design/replica-document) for the shape a
document is reduced to for tests and tooling.

## Where to go next [#where-to-go-next]

- [Overview](/docs) — why it
  exists, and when to reach for the raw plugin API instead.
- [Core concepts](/docs/quickstart/concepts) — the mental model behind
  selection modes, mappings, and the ready handshake.
- [CLI reference](/docs/cli) — scaffold a new project instead of adding the
  SDK to an existing one.
- [Emulator](/docs/emulator) — test widgets without a live Grist document.