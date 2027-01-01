# useGrist (/docs/sdk/api/use-grist)

```ts no-check
widget.useGrist(): UseGristResult // typed from the declaration
useGrist(): UseGristResult        // the same, untyped
```

`useGrist()` reads the connection of the `<GristWidgetProvider>` above it:
the one `mountGristWidget()` renders inside Grist, and
`renderWithGrist(<App />, { widget })` in a test. The access level and
columns are the widget's declaration, from `defineGristWidget()`, whose
`widget.useGrist()` is the same hook typed from it. Outside a provider
`useGrist()` throws; a component that also runs outside Grist calls
`useGristOptional()`, which returns `null` there.

Every call reads one store through `useSyncExternalStore`: a component
re-renders when a value changes. Every method is referentially stable for the
widget's lifetime, so it is safe in effect dependencies; the result object
itself is new on every change, so depend on its members, not on it.

## `UseGristOptions` [#usegristoptions]

```ts
type UseGristOptions = GristReadyOptions & {
  requiredLinking?: "target" | "source" // the link it can't work without: an alert when it is missing
  suppressAlerts?: GristSdkAlertKind[] // alert kinds mountGristWidget() never shows, e.g. ["cell-issues"]
  schema?: StandardSchema              // extra rules for the mapped records (zod 4, valibot, arktype…)
  optionsVersion?: number              // the version of the widget options it reads and writes
  migrate?: MigrateWidgetOptions       // brings older options to optionsVersion, on read
}
```

`GristReadyOptions` is what Grist's `ready()` takes: `requiredAccess`
(`"none"`, `"read table"`, `"full"`), `columns` to map, `allowSelectBy`,
`hasCustomOptions`, `onEditOptions`. See
[Provider & boundary](/docs/sdk/api/provider-boundary).

## `UseGristResult<TMapped>` [#usegristresulttmapped]

The access column is the least access a member needs. A member that needs
`"full"` fails in a widget that asked for less, and the alert above the
widget says what to change in Grist.

### Connection [#connection]

| Member | Type | Notes |
| --- | --- | --- |
| `status` | `"booting" \| "ready" \| "unavailable" \| "error"` | `"error"` too when Grist grants less access than declared. |
| `error` | `string \| null` | Why the widget can't run, else `null`. |
| `reload()` | `() => Promise<void>` | Calls `grist.ready()` again and re-reads mappings. |
| `theme` | `"light" \| "dark" \| null` | Grist's theme, `null` until Grist sends it. |

### Selection and mapping (`"read table"`) [#selection-and-mapping-read-table]

| Member | Type | Notes |
| --- | --- | --- |
| `record` | `GristRow \| null` | The selected row, `{ id, cells }`: its [cells](/docs/sdk/api/helpers#readgristcellraw-type) under their real column ids. `null` when Grist's cursor is on no row: on the empty line at the end of a table (`"new-row"`), or when a filter or a link leaves the section without a row, as a client who has no order yet does. |
| `records` | `GristRow[] \| null` | The section's rows (what its filters show). A new array each time Grist sends them again, even for a column that isn't mapped: an effect on it can read the table again. `null` until Grist has sent them: a real Grist first answers with no row while its table loads, so no row at first stays `null` for up to a second, then is the empty table it says. |
| `mode` | `"empty" \| "row" \| "new-row"` | No row, a row, or the add-row placeholder. |
| `currentTableId` | `string \| null` | The section's table. |
| `recordChosen` | `boolean \| null` | Whether `record` is the row someone chose in the section this one follows (Grist's **Select by**). `false` without such a link, or when it only filters this section, as a project does for its tasks: `record` is then a row of this section's own, the first at the start; and `false` when no row is selected. A widget that selects several rows there (`setLinkedRowSelection`) filters this section too, and Grist doesn't tell it apart: it stays `true`, with the first of them as `record`. `null` while Grist doesn't say, and in a Grist too old to (1.7.10). |
| `mappings` | `GristWidgetColumnMap` | Declared name → the Grist column id(s) mapped to it. |
| `columnMappingStatus` | `{ ok, pending?, missing, emptyMultiples }` | `pending` until Grist reports mappings; `ok` once every required column is mapped. |
| `mappedRecord` | `TMapped \| null` | The selected row under declared names: `id`, each mapped column's plain value (a list of them for `allowMultiple`), and the `cells` behind them; `null` while a required column isn't mapped. See [Typed reads](/docs/sdk/guide/typing). |
| `mappedRecords` | `TMapped[] \| null` | Every row of the section, like `mappedRecord`. |
| `cellIssues` | `readonly GristCellIssue[]` | The mapped cells in error, or that don't fit their declared type (or `schema`): `{ rowId, column, message, value }`. Such a cell is `null` in the mapped records. |
| `resolveMappedColumnId(name)` | `(name: string) => string` | The Grist column id mapped to `name`, or `name`. |
| `mapBack(patch)` | `(patch: Partial<TMapped>) => Record<string, unknown>` | A patch under declared names as real column ids, for `w.table`, which stores each value for its column. It only renames: `applyActions` would store a list as an error. An `allowMultiple` name takes a value for each of its columns; another list is skipped, and an alert names it. |
| `updateRecord(patch)`, `updateRecord(rowId, patch)` | `Promise<void>` | Writes a patch under declared names to the selected row (or to `rowId`): `mapBack` and `table.update` in one call. Rejects when no row is selected and none is given. A last argument, `{ seen: row }`, [refuses to write over a change](/docs/sdk/guide/writing-data#without-writing-over-someone-elses-change). |
| `addRecord(patch)` | `Promise<number>` | Adds a row to the section's table from a patch under declared names; resolves to its row id. |

### Reads [#reads]

| Member | Access | Notes |
| --- | --- | --- |
| `fetchRows()` | `"read table"` | The section's rows (what its filters show, in its order), each `{ id, cells }` under real column ids. |
| `fetchRows(null, { includeColumns: "normal" })` | `"full"` | The same rows with every column of the table, those the section doesn't show too. A widget that maps its columns gets the mapped ones only. |
| `fetchRows(tableId)` | `"full"` | Any table's rows, the same way, in Grist's order. |
| `fetchRows(tableId, { columnar: true })` | `"full"` | The table as Grist stores it, a list per column (`{ id: [...], Name: [...] }`): what `applyActions` copies from one row to another. |
| `listTables(options?)` | `"full"` | Table ids; Grist's own tables only with `{ includeSystem: true }`. |
| `listColumns(tableId, options?)` | `"full"` | Every column but the row id, `manualSort` and Grist's helper columns, in the order of a new view of the table in Grist: ids, types, labels, formulas; each column's settings (`widgetOptions`, such as a Choice column's `choices`), and for a Ref or RefList column the referenced table's column it shows (`visibleCol`), with that column's type and settings (`shows`; when the access rules hide that column, `{}` and no `visibleCol`). Below full access, `[]`, or, for a widget that only reads, its mapped Numeric, Int and Any columns as they were the last time it kept its columns, was saved in the document or left it: `colId`, `label`, `type`, and the number format in `widgetOptions`. A save or a return notes them only for a widget that has called `listColumns()` since it opened. [Some are left out](/docs/sdk/guide/saved-in-the-document#save-it-there). |

### Writes (`"full"`) [#writes-full]

Each one that fails rejects with a [`GristWriteError`](/docs/sdk/guide/error-handling#a-failed-call), and nothing was written, but for an [`upsert` in Grist 1.7.10](/docs/sdk/guide/writing-data#any-table-under-its-own-column-ids).

| Member | Notes |
| --- | --- |
| `table` | `create`, `update`, `upsert`, `destroy` on the section's table (single or bulk). `update` takes `{ seen }`, the row or rows as they were read. |
| `getTable(tableId)` | The same, on any table. |
| `write(make, options?)` | [Several changes as one](/docs/sdk/guide/writing-data#several-changes-as-one), in one table or more: `make` gets `add(tableId, fields)`, `update(tableId, rowId, fields, { seen })` and `remove(tableId, rowId)`. All or nothing, one Undo. Resolves to the ids of the rows added. |
| `applyActions(actions, options?)` | User actions applied together, e.g. schema changes with the [user action builders](/docs/sdk/api/helpers#user-actions). |
| `readOnly` | `true` when Grist opened the document read-only (a viewer, view mode, a snapshot): every write above is refused without reaching Grist ("No write access"), and the `read-only` alert says so. A widget [saved in the document](/docs/sdk/guide/saved-in-the-document) learns it from the first write or upload Grist refuses. Disable what would write. Widget options still save. It tells the interface what to offer; Grist itself enforces who may write. |
| `actionStatus` | `"idle" \| "running" \| "error"`: the last write. |
| `actionError` | The last failed write's message, else `null`. |

### Widget options [#widget-options]

| Member | Access | Notes |
| --- | --- | --- |
| `widgetOptions` | `"none"` | The options Grist stores for this widget, `null` until it sends them. With `optionsVersion`, migrated and without the version key. |
| `optionsIssue` | `"none"` | Why the widget may not write over its options (written by a newer version, or not migrated), or `null`. |
| `setWidgetOptions(options)` | `"none"` | Replaces them (under `optionsVersion`, if declared); rejects while `optionsIssue` is set, except `setWidgetOptions({})`, which resets them. |
| `patchWidgetOptions(patch)` | `"none"` | Merges `patch` into them, as the widget reads them; rejects while `optionsIssue` is set. |
| `configurationOpen` | `"none"` | `true` while the widget's configuration is open: Grist's "Open configuration" (with `hasCustomOptions: true`) or `openConfiguration()` opened it. With an exported `Settings`, `mountGristWidget()` draws the view ([Widget options](/docs/sdk/guide/widget-options#a-settings-view)). |
| `optionsDraft` | `"none"` | `true` once the widget's own write to its options comes back: Grist holds it as a draft of the section until its Save. `false` again on Grist's Revert, and when the configuration opens or closes (Grist tells a widget nothing on Save). |
| `openConfiguration()` | `"none"` | Opens it from the widget, as Grist's button does. |
| `closeConfiguration()` | `"none"` | Closes it: the view's close button, Escape, Cancel, or once its settings are saved. |
| `updateAvailable` | `"none"` | `true` once a newer version of a widget [saved in the document](/docs/sdk/guide/saved-in-the-document#a-newer-version) is out: mark the button that opens its settings, where it is installed. |

### Linking (`"read table"`) [#linking-read-table]

| Member | Notes |
| --- | --- |
| `setCursorPosition(pos)` | Moves Grist's cursor (`{ rowId?, field?, sectionId? }`). |
| `setLinkedRowSelection(rowIds \| null)` | The rows the widget selects, for sections linked to it (`allowSelectBy: true`). |

### Attachments and REST (`"full"`) [#attachments-and-rest-full]

| Member | Notes |
| --- | --- |
| `getAttachmentUrl(id, options?)` | A download URL carrying an access token. |
| `fetchAttachmentBlob(id, options?)` | `{ blob, contentType, address }`: the address is the file's own, without a token. |
| `uploadAttachment(file, options?)` | `{ ids, firstId }`: the new files' ids, which an Attachments cell holds as a list ([example](/docs/sdk/guide/attachments-and-rest#upload)). |
| `fetchWithAuth(path, init?)` | `fetch()` against the document's REST API (`/records`, `/sql`, …) with an access token. Only the document's own Grist instance gets the token: another origin throws. |

`options.readOnly` asks for a read-only token on the download and REST
members.

## Outside a provider [#outside-a-provider]

`useGristOptional()` returns `null` outside `<GristWidgetProvider>`, for a
component that also works without Grist.

```tsx
import { useGristOptional } from "grist-widget-sdk"

export function TableName() {
  const w = useGristOptional()
  return <span>{w ? w.currentTableId ?? "…" : "Not in Grist"}</span>
}
```

## Examples [#examples]

### Selection + write [#selection--write]

```tsx
import { defineGristWidget } from "grist-widget-sdk"

export const widget = defineGristWidget({
  requiredAccess: "full",
  columns: [{ name: "Done", type: "Bool" }],
})

function Toggle() {
  const w = widget.useGrist()
  if (w.mode !== "row" || !w.mappedRecord) return null
  const done = w.mappedRecord.Done ?? false

  return (
    <button disabled={w.actionStatus === "running"} onClick={() => w.updateRecord({ Done: !done })}>
      {done ? "Mark not done" : "Mark done"}
    </button>
  )
}
```

### Status + retry [#status--retry]

```tsx
function StatusLine() {
  const { status, error, reload } = useGrist()

  if (status === "ready") return null
  if (status === "error") return (
    <p>Error: {error} <button onClick={reload}>Retry</button></p>
  )
  if (status === "unavailable") return <p>Open this widget inside a Grist document.</p>
  return <p>Connecting…</p>
}
```

### Schema mutation [#schema-mutation]

```tsx
import { gristAddColumnAction, gristRenameColumnAction } from "grist-widget-sdk/actions"

async function migrate(w: ReturnType<typeof useGrist>) {
  await w.applyActions(
    [
      gristAddColumnAction("Tasks", "Priority", { type: "Choice" }),
      gristRenameColumnAction("Tasks", "Title", "Name"),
    ],
    { desc: "Add Priority column" },
  )
}
```

### REST [#rest]

```ts
const r = await w.fetchWithAuth("/sql", {
  method: "POST",
  body: JSON.stringify({ sql: "SELECT id, Name FROM Tasks LIMIT 5" }),
})
const data = await r.json()
```