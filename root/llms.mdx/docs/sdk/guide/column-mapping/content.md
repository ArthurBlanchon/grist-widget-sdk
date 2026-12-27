# Declare and map columns (/docs/sdk/guide/column-mapping)

A widget doesn't know the person's column names. It declares its own, and
the person maps a column of their table to each in Grist's custom widget
panel: their `Task name` to your `Title`, say. Your code only ever uses
your names.

## Declare the columns [#declare-the-columns]

```tsx
import { defineGristWidget } from "grist-widget-sdk"

export const widget = defineGristWidget({
  requiredAccess: "full",
  columns: [
    { name: "Title", type: "Text" },
    { name: "Done", type: "Bool" },
    { name: "Tags", type: "ChoiceList", optional: true, allowMultiple: true, description: "Columns of tags to show." },
  ],
})
```

| Field | |
| --- | --- |
| `name` | **Required.** The name your code uses, a valid identifier. |
| `type` | The Grist types the column may have, comma-separated (`"Text,Choice"`). Defaults to any type. It types what you read ([Typed reads](/docs/sdk/guide/typing)). |
| `title`, `description` | The label and the help text in Grist's mapping panel. |
| `optional` | `true` lets the widget render while it isn't mapped. Required by default. |
| `allowMultiple` | `true` lets the person map several columns to this name: you read their values as a list. |
| `strictType` | `true` makes `type` exact: `"Any"` then matches only an `Any` column. |

Plain strings work too (`columns: ["Title", "Done"]`), with no type.

## What the person sees [#what-the-person-sees]

Until every required column is mapped, a widget mounted with
`mountGristWidget()` shows "Map your columns" with the missing names; it
renders once they are mapped. Mappings can change at any time: the widget
re-renders with the new ones, nothing to reload. The declared columns
themselves are read once, when the widget starts.

### A first screen of your own [#a-first-screen-of-your-own]

Until it has a first column, a widget can propose them itself, in the place
of that page: `App.tsx` exports a `FirstScreen`, made by `defineFirstScreen()`.

```tsx
import { useState } from "react"
import { gristErrorText, useGrist } from "grist-widget-sdk"
import { defineFirstScreen } from "grist-widget-sdk/app"

export const FirstScreen = defineFirstScreen(({ preview, choose, asking, full, writing }) => {
  const w = useGrist()
  const [Title, setTitle] = useState("")
  const [problem, setProblem] = useState("")
  if (w.readOnly) return <p>Someone who can edit this document has to choose the columns.</p>
  if (asking) return <p>Click Accept in Grist's panel.</p>
  const keep = () =>
    choose({ Title }).then(
      (kept) => setProblem(kept ? "" : "Choose the column in Grist's panel."),
      (err) => setProblem(gristErrorText(err))
    )
  return (
    <>
      <select aria-label="Title" value={Title} onChange={(e) => setTitle(e.target.value)}>
        <option value="" disabled>Choose a column</option>
        {Object.keys(w.records?.[0]?.cells ?? {}).map((id) => <option key={id}>{id}</option>)}
      </select>
      <button disabled={!Title} onClick={keep}>Use this column</button>
      {problem ? <p role="alert">{problem}</p> : null}
      {/* Only in a widget that only reads: it was given full access, and its columns weren't kept. */}
      {full && !writing ? <p>This widget still has full access. Choose again, or lower it in Grist's panel.</p> : null}
      {Title ? preview({ Title }) : null}
    </>
  )
})
```

- **`preview(mappings)`** is the widget itself with these columns, on the
  person's own rows. Nothing in it can be clicked, and the SDK refuses all
  it would write.
- **`choose(mappings)`** writes them, once, and the widget opens. When it can be
  [saved in the document](/docs/sdk/guide/saved-in-the-document) and is there
  once, the same write saves it too. The screen can't know beforehand: say there
  that it may also save it. `choose()` resolves to `false` when several
  copies of the widget wait for their columns on the same table: the person then
  chooses in Grist's panel. It rejects, and no alert shows, when Grist refuses the
  write, or for a column of a type the declaration doesn't take.
- **A widget that only reads** asks for full access in Grist's panel, for that
  write alone, which sets it back. The screen says so while `asking`, and
  `stopAsking()` takes the request away. If the write then can't be made, the
  screen shows again with `full`: ask the person to choose again, or to lower
  the access in that panel.
- **Columns chosen in Grist's panel always win.** From the first one,
  "Map your columns" asks for the others. It also shows when the widget is given
  another table: its columns are then chosen in that panel.

## Read under your names [#read-under-your-names]

```tsx
import { defineGristWidget } from "grist-widget-sdk"

export const widget = defineGristWidget({
  requiredAccess: "read table",
  columns: [
    { name: "Title", type: "Text" },
    { name: "Done", type: "Bool" },
  ],
})

export default function App() {
  const w = widget.useGrist()
  if (!w.mappedRecord) return <p>Select a task.</p>
  return (
    <p>
      {w.mappedRecord.Title} {w.mappedRecord.Done ? "(done)" : ""}
    </p>
  )
}
```

- **`w.mappedRecord`** is the selected row under your names, typed from
  the declaration, or `null` while a required column is unmapped or no row
  is selected. **`w.mappedRecords`** is every row of the section the same
  way.
- **`w.mappings`** says which column each name is mapped to (`{ Title:
  "Task_name" }`), a list for an `allowMultiple` name, `null` for a single
  name left unmapped.
- **`w.columnMappingStatus`** says whether the widget can render: `ok`,
  and the `missing` names. `mountGristWidget()` already waits on it; a
  component that renders outside its boundary checks it.

### The other columns [#the-other-columns]

Once the person maps a column, Grist sends the widget **only the mapped
columns** and the row id, in `w.mappedRecord`, `w.mappedRecords` and the
raw `w.record`. A widget that also needs other columns (a template naming
any column of the table, say) reads the table itself with
`w.fetchRows(tableId)`, which needs full access and follows the
document's access rules.

## Write under your names [#write-under-your-names]

```tsx
import { defineGristWidget } from "grist-widget-sdk"

export const widget = defineGristWidget({
  requiredAccess: "full",
  columns: [
    { name: "Title", type: "Text" },
    { name: "Done", type: "Bool" },
  ],
})

export default function App() {
  const w = widget.useGrist()
  if (!w.mappedRecord) return <p>Select a task.</p>
  const { Done } = w.mappedRecord
  return <button onClick={() => w.updateRecord({ Done: !Done })}>{Done ? "Reopen" : "Done"}</button>
}
```

`w.updateRecord` writes the selected row, and `w.addRecord` a new one,
under your names: the SDK writes each value into the column mapped to it, and
stores it as Grist does there. A name mapped to several columns
(`allowMultiple`) takes a list, a value for each. See
[Write data](/docs/sdk/guide/writing-data).

## Several columns under one name [#several-columns-under-one-name]

With `allowMultiple`, the person maps any number of columns to one name,
and `w.mappedRecord.Tags` holds one value per mapped column, in their
order: a widget showing "every tag column" reads them as one list.