# Errors and alerts (/docs/sdk/guide/error-handling)

A widget mounted with `mountGristWidget()` shows most problems on its own.
This page says where each one appears, and what your code does about it.

## Before the widget renders [#before-the-widget-renders]

Until the widget can work, a screen takes its place:

| Screen | When | What fixes it |
| --- | --- | --- |
| Connecting to Grist | Grist hasn't answered yet | Nothing: it passes |
| Open inside Grist | The page isn't in a Grist custom widget, or Grist's plugin API didn't load | Opening it in a Grist document |
| More access needed | Grist granted less than the declaration's `requiredAccess` | The person accepts, or sets the level in the custom widget panel |
| Something went wrong | Grist refused or didn't answer the connection (30 s) | The retry button, which connects again |
| Map your columns | A required declared column isn't mapped | The person maps it in the panel |

Your component never renders in these states: it can assume it is
connected, with the access it asked for and its required columns mapped.

## Alerts above the widget [#alerts-above-the-widget]

While the widget runs, what needs the person's attention shows above it:

| Kind | When |
| --- | --- |
| `action-error` | A write failed, with Grist's message and "Report a problem" when the declaration has a `reportUrl` |
| `access-insufficient` | A read or write needed more access than granted |
| `column-mapping`, `mapping-pending` | A required column lost its mapping, or Grist hasn't sent the mappings yet |
| `map-back-skip` | A write skipped a name mapped to several columns |
| `cell-issues` | A mapped cell doesn't fit its declared type |
| `section-not-linked`, `source-not-wired` | The widget declares `requiredLinking` and its section isn't linked that way ([Widget linking](/docs/sdk/guide/linking-and-theme)) |
| `read-only` | The document is open read-only and the widget writes |

To turn a kind off, list it in the declaration:

```ts no-check
export const widget = defineGristWidget({
  requiredAccess: "read table",
  suppressAlerts: ["cell-issues"],
})
```

## A failed call [#a-failed-call]

Every call that reaches Grist returns a promise that rejects with Grist's
error. Writes also set `w.actionStatus` to `"error"` and `w.actionError` to
the message, until the next write:

```tsx
import { defineGristWidget } from "grist-widget-sdk"

export const widget = defineGristWidget({
  requiredAccess: "full",
  columns: [{ name: "Done", type: "Bool" }],
})

export function Save() {
  const w = widget.useGrist()
  return (
    <button disabled={w.actionStatus === "running"} onClick={() => w.updateRecord({ Done: true })}>
      {w.actionStatus === "error" ? "Try again" : "Mark done"}
    </button>
  )
}
```

A write nobody awaits, as here, logs nothing more: the alert already says
it failed. Await it (and catch) when the widget does something next.

A write fails in one way: its promise rejects with a `GristWriteError`, and
nothing was written, but for an [`upsert` in Grist 1.7.10](/docs/sdk/guide/writing-data#any-table-under-its-own-column-ids).

```tsx
import { GristWriteError } from "grist-widget-sdk"

export async function save(write: () => Promise<void>) {
  try {
    await write()
    return "Saved"
  } catch (err) {
    return err instanceof GristWriteError && err.reason === "conflict" ? "Someone changed it meanwhile" : "Not saved"
  }
}
```

| `reason` | Why |
| --- | --- |
| `"invalid"` | The column doesn't take the value, a formula computes it, or there is no such column that this person can see (`applyActions` can update one they can't) |
| `"hidden"` | The access rules hide the cell from this person |
| `"conflict"` | The cell isn't as `seen` says ([Write data](/docs/sdk/guide/writing-data#without-writing-over-someone-elses-change)) |
| `"refused"` | Grist said no: `message` has its words |

`cells` lists each cell at fault, `{ rowId, column, message, now }`: `now` is
what it holds, for a conflict or a hidden cell. It is empty for `"refused"`.

To show the failure, write [`gristErrorText(err)`](/docs/sdk/api/helpers#gristerrortexterror),
as the alert does: in the widget's language for the common reasons, else in
Grist's words, which are in English. `err.message` and `w.actionError` are
always in English, to log or compare.

A form that words the failure beside its own button passes `alert: false`,
as in `w.updateRecord(patch, { alert: false })`: no alert shows, and
`w.actionStatus` goes back to `"idle"`. `applyActions`, `uploadAttachment`
and `table.destroy` take it too. Then nothing but your code tells the person.

## A cell that doesn't fit [#a-cell-that-doesnt-fit]

In the mapped records, a cell in error, or that doesn't fit its declared type,
is `null`, and `w.cellIssues` lists which and why: the row, the column, a
message and the cell. The `cell-issues` alert shows the count.

`row.cells.Amount` says what a `null` was, in any row: `kind` is `"error"`,
`"misfit"`, `"hidden"` or `"empty"`. To show a cell, write
`gristCellText(cell)`: `#DIV/0!`, `CENSORED`. See
[Typed reads](/docs/sdk/guide/typing).

## A widget that stops working [#a-widget-that-stops-working]

When the widget throws while rendering, "The widget stopped working"
replaces it, with a button that reloads it and, with a `reportUrl` in the
declaration, a "Report a problem" link
([When something goes wrong](/docs/sdk/api/app#when-something-goes-wrong)).
The error stays uncaught: it shows in the browser's console, and a
`renderWithGrist` test of a widget that throws fails. A part of your
widget that should fail on its own, without taking the rest with it,
gets an error boundary of yours around it.