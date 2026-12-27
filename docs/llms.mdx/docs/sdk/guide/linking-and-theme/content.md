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

Not from a widget on a summary table: a view of its source would show the rows that have the same ids there, which are others. `setCursorPosition` shows the right ones.

Both methods throw if the Grist version doesn't expose them. Guard accordingly when supporting older hosts.

## Theme [#theme]

Inside Grist, a widget mounted with
[`mountGristWidget()`](/docs/sdk/api/app) takes Grist's look, with nothing
to set up: light or dark, its colours, font and corner radius, and the
colours of an organisation that styles its Grist with a `custom.css`.
Outside Grist, the widget keeps the theme of its own `src/index.css`.

Style with shadcn's variables, or the Tailwind classes that read them, and
the widget follows:

```tsx
export function Total({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border bg-card p-4 text-card-foreground">
      <p className="text-muted-foreground">{label}</p>
      <p className="font-semibold text-primary">{value}</p>
    </div>
  )
}
```

A colour written in the code (`#fff`, `bg-white`) stays the same in every
Grist, dark ones included.

### What Grist's theme sets [#what-grists-theme-sets]

| Variables | From Grist |
| --- | --- |
| `--background`, `--foreground`, `--muted-foreground` | the page, its text, its secondary text |
| `--card`, `--popover` | the page, slightly raised in the dark |
| `--muted`, `--secondary`, `--sidebar` | the side panels |
| `--primary`, `--ring`, `--accent` | the main colour: buttons and links, the focus ring, a selection's tint |
| `--border`, `--input` | the lines; a control's edge |
| `--destructive` | the error colour |
| `--chart-1` to `--chart-5` | the main colour, then the widget's own chart colours without the one closest to it |
| `--radius`, `--font-sans` | the controls' corners; the font |

Grist's colours aren't copied as they are: white on Grist's green is only
2.7:1. Each one is moved, no further than needed, until text reaches 4.5:1
and controls 3:1 (WCAG AA), whatever colour an organisation picks. A value
a Grist doesn't send leaves the widget's own.

The variables are set on `<html>` while the page is open, over the
stylesheet. To keep a colour of your own inside Grist, say so in
`src/index.css`:

```css
:root {
  --primary: oklch(0.55 0.2 290) !important;
  --primary-foreground: white !important;
}
```

Under [a document's own theme](#a-theme-for-one-document) that was adjusted, a
button's colours are `--primary-surface` and `--primary-surface-foreground`:
set them too.

A choice's colours come from the document, not from the theme: read them
with the column's options.

### A theme for one document [#a-theme-for-one-document]

Whoever edits a document can give its widgets another theme than Grist's. The
settings of any widget with full access have **Theme**, where to paste a theme
made for shadcn as [ui.shadcn.com/themes](https://ui.shadcn.com/themes) and
others give it: a `:root` and a `.dark` block.

- **It reaches every widget of the document that comes from the same site,**
  those that only read included, at once and for everyone, in one change that
  one Undo takes back. A widget from another site is left alone. One added
  later, with full access, offers the theme in its own settings.
- **It goes over Grist's,** by the same variables: what it leaves out stays
  Grist's. **Return to Grist's colours** takes it away.
- **Only its colours, `--radius` and `--font-sans` are kept:** no other
  variable, no `var()`, no address. A font isn't loaded: it shows on the
  computers that have it.
- **A pasted colour is kept as it is,** hard to read or not: it is a choice.
  A variable left out goes with the others, moved until it reads as Grist's
  are.
- **The settings name the colours that are hard to read,** in the light and in
  the dark. Every theme of shadcn's has some: the outline of its fields, and
  often a main colour made for a button, too dark or too light for a link.
  Beside them, **Adjust the colours that are hard to read** makes text, links
  and outlines lighter or darker, as far as it takes. It is off until someone
  turns it on, and goes with the theme (`--adjust-contrast: on` in its text).
- **Adjusted, a button keeps the pasted main colour** (`bg-primary`), and what
  is written or outlined in it takes the one that was moved (`text-primary`,
  `border-primary`, `--primary`). Draw a line with `border-primary`, not with
  `bg-primary`.
- **Whoever reads Grist in high contrast keeps it.**

A widget made before `src/index.css` had `--primary-surface` takes the moved
colour on its buttons too. The
[CLI's changelog](https://github.com/ArthurBlanchon/grist-widget-sdk/blob/main/packages/create-grist-widget/CHANGELOG.md)
gives the three lines to change.

A widget has nothing to do to take the theme, which is kept with its
[options](/docs/sdk/guide/widget-options), out of its sight. To offer it, it
needs full access, and a Settings view or to be one
[a document can hold](/docs/sdk/guide/saved-in-the-document).

### Sizes [#sizes]

Grist's own panels are compact: text of 13 px, fields 28 px high. A widget
made from the template has the same sizes with a mouse, and shadcn's larger
ones on a touch screen. They are three variables in `src/index.css`, and
the margins, heights and text follow them:

```css
@layer base {
  html {
    @media (pointer: fine) {
      --spacing: 0.21875rem;
      --text-sm: 0.8125rem;
      --text-base: 0.875rem;
    }
  }
}
```

Remove them for a roomier widget. Two things to keep in a field or a button
of your own: 16 px of text in a field on a touch screen
(`text-sm pointer-coarse:text-base`), or iOS zooms in on it, and at least
24 by 24 px for a button (`min-h-[24px] min-w-[24px]`).

### Until Grist has sent it [#until-grist-has-sent-it]

Grist sends its theme as soon as the widget is ready. Until then the widget
draws nothing, and Grist's page shows through, so no other colour flashes
first. A host that sends no theme gets the widget's own, in the OS setting.

An organisation's colours need a Grist that passes them to widgets: Grist
1.7.22 does, with `APP_STATIC_INCLUDE_CUSTOM_CSS=true` and a `custom.css`
that sets Grist's `--grist-theme-*` variables. Grist 1.7.10 styles its own
page and sends widgets plain Grist's colours.

### In JavaScript [#in-javascript]

A canvas, a map or a chart library that wants colours as values reads them
from the page, and reads them again when they change:

```ts
function onThemeChange(draw: () => void) {
  draw()
  const observer = new MutationObserver(draw)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style"] })
  return () => observer.disconnect()
}

const primary = () => getComputedStyle(document.documentElement).getPropertyValue("--primary")
```

[`useTheme()`](/docs/sdk/api/app) says whether the page is light or dark,
and `useGrist().theme` what Grist sent: `"light"`, `"dark"`, or `null`
until then.