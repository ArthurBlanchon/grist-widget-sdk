---
"create-grist-widget": patch
---

The template's theme darkens muted text in the light theme (`--muted-foreground: oklch(0.53 0 0)`, where shadcn's default is `0.556`): 4.8:1 on `--muted` and `--accent` backgrounds, where the default's 4.3:1 is under WCAG AA. It is the catalog's value. A new scaffold gets it. Existing widgets can change that line in `:root` of `src/index.css`, which is theirs: `upgrade` doesn't touch it.
