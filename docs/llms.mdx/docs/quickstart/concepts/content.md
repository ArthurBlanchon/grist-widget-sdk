# Core concepts (/docs/quickstart/concepts)

A short mental model for the parts of Grist your widget interacts with, and how the SDK reflects them.

## The widget lives in an iframe [#the-widget-lives-in-an-iframe]

A Custom Widget is an iframe embedded by the Grist host. Communication happens through `grist-plugin-api.js`, which exposes a global `grist` object and a request/event channel back to the document.

```text
┌─────────────────────────────┐
│ Grist host document         │
│  ┌───────────────────────┐  │
│  │ widget iframe         │  │
│  │  grist-plugin-api.js  │  │
│  │  grist-widget-sdk     │  │
│  │  your React widget    │  │
│  └───────────────────────┘  │
└─────────────────────────────┘
```

The SDK shields you from the iframe lifecycle, the `grist.ready` handshake, and the event streams ([How the SDK works](/docs/sdk/how-it-works)).

## Sections, selection, and modes [#sections-selection-and-modes]

A Custom Widget is attached to a **section** of a Grist page. The section has:

- A **current table** (`w.currentTableId`).
- A **cursor row** — what `grist.onRecord` reports as `w.record`.
- A **visible row set** — what `grist.onRecords` reports as `w.records`.
- A **new-row placeholder** — when the user clicks the blank trailing row, `grist.onNewRecord` fires.

The SDK derives a single `w.mode` for you:

```ts
type GristWidgetMode = "empty" | "row" | "new-row"
```

| mode | meaning |
| --- | --- |
| `empty` | No row selected (or section is empty). |
| `row` | A real row is selected. `w.record` is non-null. |
| `new-row` | The user is on the blank "create" row, or the section has no row to show. `w.record` is null. |

Render branches against `mode` instead of combining `record == null` with other flags yourself.

## Column mapping [#column-mapping]

Widgets declare **logical** column names (the names *your code* uses). The user maps them to real columns in the section configuration UI. This means a widget that wants `Title` and `Done` works on any table that has any two columns the user is willing to map.

The SDK exposes:

- `w.mappings` — `{ logicalName → realColId }`, as Grist reports it.
- `w.mappedRecord` — the selected row under logical names, each cell a plain value, or `null` when required mappings are missing.
- `w.columnMappingStatus` — `{ ok, pending?, missing, emptyMultiples }` to gate UI.
- `w.mapBack(patch)` — reverse-map a logical patch to a real-column patch ready for writes.

Once a widget declares columns and the user maps them, Grist sends it only the mapped columns: `w.record` and `w.records` hold those and the row id, nothing else. A widget that also reads other columns (a template naming any of them, say) declares no columns, or reads the table itself with `w.fetchRows(tableId)`, which needs full access. The emulator does the same.

See [Declare and map columns](/docs/sdk/guide/column-mapping).

## Values and cells [#values-and-cells]

Grist sends cells in its own form: a day as a number of seconds, a list as `["L", ...]`, an error as `["E", ...]`, a cell the access rules hide as `["C"]`. A widget never sees it:

- `w.mappedRecord` and `w.mappedRecords` hold plain values: `Due` is `"2026-01-05"`, `Tags` is `["home"]`, and a reference is its row's id. A cell that has no value (hidden, in error) is `null`.
- `.cells`, on any row, holds the cells themselves, which say what a `null` was. `gristCellText(cell, column)` writes one as Grist does: an amount in its currency, a person's name rather than their row id.
- A write takes the same plain values, and the SDK stores them as Grist does.

See [Typed reads](/docs/sdk/guide/typing).

## Reads vs writes [#reads-vs-writes]

| Path | Use for |
| --- | --- |
| `w.record` / `w.records` (subscriptions) | Reactive selection — *re-renders when Grist updates*. |
| `w.fetchRows()` | One-off read of the current section. |
| `w.fetchRows(tableId)` | One-off read of any table by id (full access). |
| `w.table.*` / `w.getTable(id).*` | All record CRUD. |
| `w.applyActions([...])` | Schema mutations (add/rename/remove tables, columns) or operations needing custom undo descriptions. |

## How the SDK fits in [#how-the-sdk-fits-in]

The declaration, the one `grist.ready()` call, the provider and boundary
that `mountGristWidget()` renders, and why tests run the same code: see
[How the SDK works](/docs/sdk/how-it-works).