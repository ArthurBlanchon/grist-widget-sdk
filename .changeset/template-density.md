---
"create-grist-widget": minor
---

A new widget is as compact as Grist's own panels: with a mouse, a field is 28 px high and its text 13 px. On a touch screen, shadcn's sizes stay, with 16 px in a field, below which iOS zooms.

An existing widget gets it with three changes, as in the template:

- In `src/index.css`, add to `html` in the base layer: `@media (pointer: fine) { --spacing: 0.21875rem; --text-sm: 0.8125rem; --text-base: 0.875rem; }`.
- In `src/components/ui/button.tsx`, add `min-h-[24px] min-w-[24px]` to the button's first classes, so that the smallest one stays easy to hit. In `src/components/ui/tabs.tsx`, add `min-h-[24px]` after the trigger's `h-[calc(100%-1px)]`, for the same reason.
- In `src/components/ui/input.tsx`, `text-base` becomes `text-sm` and `md:text-sm` becomes `pointer-coarse:text-base`: a narrow panel isn't a phone.
