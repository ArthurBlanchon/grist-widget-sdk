---
"create-grist-widget": minor
---

The template's stylesheet leaves its font and its first paint to Grist: a new widget shows in Grist's colours and font (see `grist-widget-sdk`), with no white or black page before them.

An existing widget gets Grist's colours from the SDK alone. For the font and the first paint, change three things, as in the template:

- In `src/index.css`, the font becomes a variable: `--font-sans: var(--font-sans);` in `@theme inline`, and the font's name in `:root` (`--font-sans: 'Geist Variable', sans-serif;`).
- In `src/index.css`, `:root` has `color-scheme: light dark;`, a `.light { color-scheme: light; }` block goes before `.dark`, and the base layer sets the background only once the theme is known: `html { @apply font-sans; }` and `:is(.light, .dark), :is(.light, .dark) body { @apply bg-background text-foreground; }`, in place of its `html`, `body` and `#root` rules.
- In `index.html`, remove the two `@media (prefers-color-scheme: …)` blocks, and the `font-family` line, which hides Grist's font.

Two of the template's components had a see-through colour that some main or text colours make hard to read. In `src/components/ui/`, change them in yours if it has them: in `button.tsx`, `hover:bg-primary/80` becomes `hover:bg-[color-mix(in_oklch,var(--background-color-primary,var(--primary)),var(--foreground)_15%)]`, and `dark:bg-destructive/20 dark:hover:bg-destructive/30` goes; in `tabs.tsx`, `text-foreground/60` becomes `text-muted-foreground`.
