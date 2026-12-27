# Read data (/docs/sdk/guide/reading-data)

A widget reads two ways:
- **what the section shows,** kept up to date: the selected row and the
  section's rows re-render the widget whenever Grist changes them;
- **anything else, on demand:** another table, the document's schema.

Use the first for the widget's view; the second for what it fetches when
something happens.

## What the section shows [#what-the-section-shows]

```tsx
import { defineGristWidget } from "grist-widget-sdk"

export const widget = defineGristWidget({
  requiredAccess: "read table",
  columns: [{ name: "Title", type: "Text" }],
})

export default function App() {
  const w = widget.useGrist()
  if (w.mode === "new-row") return <p>Add the row in Grist, then select it.</p>
  return (
    <section>
      <h1>{w.mappedRecord?.Title ?? "Select a row"}</h1>
      <p>{w.mappedRecords?.length ?? 0} rows in this section</p>
    </section>
  )
}
```

| | |
| --- | --- |
| `w.mappedRecord` | The selected row under your declared names, typed, or `null` ([Declare and map columns](/docs/sdk/guide/column-mapping)). |
| `w.mappedRecords` | The section's rows (its filters, its order) the same way. |
| `w.mode` | `"row"` when a row is selected, `"empty"` when none is, `"new-row"` on the blank line Grist adds at the end, where Grist also is when the section shows no row. `w.record` is null in both. |
| `w.record`, `w.records` | The same rows as cells, `{ id, cells }`, under the table's own column ids. |
| `w.widgetOptions` | The widget's saved options ([Widget options](/docs/sdk/guide/widget-options)). |

The mapped rows hold plain values: a text, a number, a day (`"2026-01-05"`), a
list, a reference's row id. A cell that has none, hidden or in error, is
`null`, and `w.mappedRecord.cells` says why
([Typed reads](/docs/sdk/guide/typing)).

## On demand [#on-demand]

These return promises. Under `mountGristWidget()`, the widget only renders
once it is connected, so they can be called from any handler or effect.

| Method | Returns |
| --- | --- |
| `w.fetchRows()` | The section's rows as they are now, like `w.records`. |
| `w.fetchRows(null, { includeColumns: "normal" })` | The same rows with the columns the section doesn't show too. Needs full access. |
| `w.fetchRows(tableId)` | Any table's rows, `{ id, cells }`, in Grist's order. Needs full access. |
| `w.listTables()` | The document's tables (pass `{ includeSystem: true }` for Grist's own). |
| `w.listColumns(tableId)` | A table's columns (`colId`, `type`, `label`…), without its rows. |

### Watching another table [#watching-another-table]

Only the section's rows update by themselves: Grist sends no event when
another table changes. Fetch it again on a timer:

```tsx
import { useEffect, useState } from "react"
import { defineGristWidget, type GristRow } from "grist-widget-sdk"

export const widget = defineGristWidget({ requiredAccess: "full" })

export function useReports() {
  const { fetchRows } = widget.useGrist()
  const [rows, setRows] = useState<GristRow[]>([])
  useEffect(() => {
    const load = () => void fetchRows("Reports").then(setRows, () => {})
    load()
    const timer = setInterval(load, 10_000)
    return () => clearInterval(timer)
  }, [fetchRows])
  return rows
}
```

## The whole document [#the-whole-document]

`useGristSchema()` (full access) gives the document's tables, columns and
optionally sample rows, as a structure or as one JSON string, for a model's
context for example:

```ts no-check
const schema = useGristSchema({ excludeSystemTableData: true, replicaRowMode: "schema+samples", sampleRowLimit: 5 })
schema.documentJson // a JSON string of the document's shape
```

See [`useGristSchema`](/docs/sdk/api/use-grist-schema).

## A cell read some other way [#a-cell-read-some-other-way]

The REST API and a user action give cells as Grist stores them.
[`readGristCell`](/docs/sdk/api/helpers#readgristcellraw-type) reads one:

```ts no-check
import { readGristCell } from "grist-widget-sdk"

readGristCell(1773619200, "Date") // { kind: "date", value: "2026-03-16" }
```