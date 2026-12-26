---
"create-grist-widget": patch
---

A widget whose `SPEC.md` says `access: none` or `access: read table` takes the document's theme and can't give it, which needs full access: its build leaves that new part of the settings out.

In a new widget, when the document's theme is adjusted to be readable, a button keeps its pasted colour and only links and outlines take the adjusted one. In yours, the button takes it too, until you change three lines:

- in `src/index.css`, under `@theme inline`, `--color-primary-foreground: var(--primary-foreground);` becomes `--color-primary-foreground: var(--primary-surface-foreground, var(--primary-foreground));`;
- on the line after it, add `--background-color-primary: var(--primary-surface, var(--primary));`;
- in `src/components/ui/button.tsx`, the hover class of the `default` variant becomes `hover:bg-[color-mix(in_oklch,var(--background-color-primary,var(--primary)),var(--foreground)_15%)]`.
