---
"create-grist-widget": minor
---

A new widget looks like a part of Grist: its colours and its font, no white or black page before them, and the density of its panels. With a mouse, a field is 28 px high and its text 13 px. On a touch screen, shadcn's sizes stay, with 16 px in a field, below which iOS zooms.

An existing widget gets Grist's colours from `grist-widget-sdk` alone. The rest is in files that are yours, to change as in the template:

- `index.html`: remove the two `@media (prefers-color-scheme: …)` blocks, and the `font-family` line, which hides Grist's font.
- `src/index.css`, the font: `--font-sans: var(--font-sans);` in `@theme inline`, and its name in `:root` (`--font-sans: 'Geist Variable', sans-serif;`).
- `src/index.css`, the first paint: `:root` has `color-scheme: light dark;`, a `.light { color-scheme: light; }` block goes before `.dark`, and `html { @apply font-sans; }` and `:is(.light, .dark), :is(.light, .dark) body { @apply bg-background text-foreground; }` replace the base layer's `html`, `body` and `#root` rules.
- `src/index.css`, the density: add `@media (pointer: fine) { --spacing: 0.21875rem; --text-sm: 0.8125rem; --text-base: 0.875rem; }` to that `html` rule.
- `src/index.css`, a button in the colour of the document's theme: in `@theme inline`, `--color-primary-foreground: var(--primary-foreground);` becomes `--color-primary-foreground: var(--primary-surface-foreground, var(--primary-foreground));`, and the line after it is `--background-color-primary: var(--primary-surface, var(--primary));`. Without them, a button takes the colour adjusted for links when the theme is made readable.
- `src/components/ui/button.tsx`: `min-h-[24px] min-w-[24px]` among the button's first classes, `hover:bg-primary/80` becomes `hover:bg-[color-mix(in_oklch,var(--background-color-primary,var(--primary)),var(--foreground)_15%)]`, and `dark:bg-destructive/20 dark:hover:bg-destructive/30` goes.
- `src/components/ui/tabs.tsx`: `min-h-[24px]` after the trigger's `h-[calc(100%-1px)]`, and `text-foreground/60` becomes `text-muted-foreground`.
- `src/components/ui/input.tsx`: `text-base` becomes `text-sm`, and `md:text-sm` becomes `pointer-coarse:text-base`: a narrow panel isn't a phone.
