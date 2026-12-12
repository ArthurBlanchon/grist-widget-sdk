# Widget linking & theme (/docs/sdk/guide/linking-and-theme)

## Widget linking [#widget-linking]

Two Grist sections can be linked. A "selector" widget drives the cursor or row selection of another linked widget. Two methods cover this:

```ts
await w.setCursorPosition({ rowId: 42 })
await w.setLinkedRowSelection([1, 3, 7])
```

To **enable your widget as a linking source**, declare it at provider time:

```tsx no-check
<GristWidgetProvider options={{ allowSelectBy: true }}>
```

### The link a widget can't work without [#the-link-a-widget-cant-work-without]

Most widgets work unlinked: they show the whole table, and can drive
other sections if someone wants them to. A widget that can't work without
a link says which in its declaration, and an alert above it says when
Grist reports that link missing:

```ts
import { defineGristWidget } from "grist-widget-sdk"

// It shows the row selected in another section (SELECT BY in Grist's
// creator panel, Data): `section-not-linked` when its section follows none.
export const form = defineGristWidget({ requiredLinking: "target" })

// It is there to drive other sections: `source-not-wired` when none follows it.
export const picker = defineGristWidget({ allowSelectBy: true, requiredLinking: "source" })
```

Without `requiredLinking`, no linking alert shows. `"source"` needs
`allowSelectBy: true`, or Grist offers no section the widget to follow;
the SDK warns in the console. A Grist that doesn't report linking (an
older one, the emulator) shows neither alert.

### `setCursorPosition` [#setcursorposition]

Moves the cursor in the linked widget. Accepts a subset of Grist `CursorPos`:

```ts
type GristCursorPos = {
  rowId?: number
  field?: string
  colRef?: string
  sectionId?: number   // ignored in linking flows; useful for some embeddings
}
```

### `setLinkedRowSelection` [#setlinkedrowselection]

Sets the rows visible in a linked target widget. Pass `null` to clear:

```ts
await w.setLinkedRowSelection(null)
```

Both methods throw if the Grist version doesn't expose them. Guard accordingly when supporting older hosts.

## Theme [#theme]

`useGrist()` exposes `w.theme` which reflects the host theme:

```ts
type GristTheme = "light" | "dark"
w.theme  // GristTheme | null   (null until the host emits the first event)
```

Use this to set up a class on your root element:

```tsx
<div className={w.theme === "dark" ? "dark" : ""}>
  <YourWidget />
</div>
```

### How it works [#how-it-works]

The SDK listens on `grist.on("message")` for host theme updates (`msg.theme`, with
`appearance: "light" | "dark"` in production Grist). The latest parsed value is
stored and surfaced. If the host never sends a theme message, `w.theme` stays
`null` — fall back to `prefers-color-scheme` or a stored option.

## Combined example [#combined-example]

```tsx
function App() {
  const w = useGrist()

  if (w.mode === "empty") return <p>Select a row.</p>

  return (
    <div data-theme={w.theme ?? "light"}>
      <button onClick={() => w.setCursorPosition({ rowId: w.record!.id })}>
        Re-center cursor
      </button>
    </div>
  )
}
```