# 0008. One design system for every catalog widget

- **Status:** accepted
- **Date:** 2026-11-14
- **Amended:** 2026-12-25, the npm package's kit is built from the same copy;
  2026-12-26, a document can have its own theme

## Context

Thirty to a hundred widgets must look like one product, meet a production bar on design, and be restyled without touching each one. Inside Grist, each must look like part of the page it sits in, in light, in dark, and in an organisation's own colours.

## Decision

- Catalog widgets use shadcn/ui from one shared copy, `widgets/_shared/ui/`, with the factory's only `components.json`.
- `grist-widget-sdk/kit` is built from that copy and from `widgets/_shared/grist/`, never from a second one: a widget outside the catalog imports what the catalog's are made of.
- Every colour, radius and font is one of shadcn's variables (`--primary`, `--border`, `--radius`, `--chart-1`…). Widget code hard-codes no colour, pixel size or arbitrary Tailwind value; lint enforces it. Third-party views take their colours from the same variables.
- The variables have these sources, each over the one before:
  1. the widget's own theme: the catalog's is `widgets/_shared/theme.css`;
  2. inside Grist, Grist's theme, an organisation's `custom.css` included. The SDK sets it on the page (`packages/core/src/app/grist-theme.ts`), so a widget made outside this repository has it too.
  3. the document's own theme, a shadcn theme pasted in the settings of one of its widgets. It goes on top, in that same place, for every widget of the document that comes from the same site.
- The document's theme is text from anywhere that ends in the page's styles: only shadcn's variables are read, and only values that name nothing else, a colour in figures, a size, the names of fonts (`packages/core/src/app/pasted-theme.ts`). It is read again at each opening, whoever wrote it.
- It is a copy in each widget's options (ADR 0017), not one place in the document: a widget that only reads is told nothing else by Grist, and a change shows without a reload.
- Grist's names aren't a contract: one it doesn't send leaves the widget's own value.
- Contrast is computed, not assumed: Grist's colours are moved, only as far as needed, to WCAG AA (4.5:1 for text, 3:1 for a control and a chart's mark).
- A colour someone pasted is their choice, and is kept as it is: the maintainer's decision, on pictures of both. The settings name those that are hard to read, and a switch beside them, off by default, moves them as Grist's are. It is kept in the theme's own text (`--adjust-contrast: on`), so it reaches every widget as the theme does, and one Undo takes it back. A variable that wasn't pasted is nobody's choice: it is always moved until it reads with the others. Each of shadcn's 24 themes has colours under WCAG AA, if only its fields' outline.
- Once adjusted, the main colour has two values. `--primary` is moved, for what is written or outlined in it; `--primary-surface` stays as pasted, for a button, whose own text is the one that moves. In shadcn's 24 themes, light and dark, 17 main colours of 48 are under 3:1 on the page, and no button is hard to read. Grist's own colours have one value: a button's text there is the page's colour, so a button reads where a link does.
- Whoever chose Grist's high contrast (`HighContrastLight`) keeps it, whatever the document's theme.
- Sizes come from the same place. With a mouse, `theme.css` sets shadcn's `--spacing` and text sizes to the density of Grist's own panels (a field 28 px high, text 13 px); a touch screen keeps shadcn's sizes, 16 px in a field, below which iOS zooms. A target is never under 24 px (WCAG 2.2 AA).
- A choice's colours belong to the document: they stay as they are.
- Every widget ships in English and French from the first wave.

## Consequences

- A shadcn update is made once, for every widget.
- `theme.css` decides what a widget looks like outside Grist, and whatever Grist's theme doesn't say.
- A widget's main colour can be a shade darker or lighter than Grist's own buttons: white on Grist's green is 2.7:1.
- A widget draws nothing until Grist's theme arrives, rather than colours that change.
- A saved widget's page is written again with each change of theme, as with each setting (ADR 0013): the settings say what it adds to the document's history.
- An organisation's colours reach a widget only from a Grist that sends them: 1.7.22 does, 1.7.10 sends plain Grist's.
- CI fails on a translation key missing from either language.
