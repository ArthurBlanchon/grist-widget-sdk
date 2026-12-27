---
"grist-widget-sdk": minor
---

Inside Grist, a widget mounted with `mountGristWidget()` takes Grist's colours, font and corner radius, with nothing to set up, and those of an organisation that styles its Grist with a `custom.css` (from a Grist that passes them to widgets: 1.7.22 does, 1.7.10 doesn't). The SDK sets them as shadcn's variables (`--primary`, `--background`, `--border`, `--radius`, `--font-sans`, `--chart-1`…) on `<html>`, over the widget's stylesheet, and moves each colour as far as it takes for text to reach 4.5:1 and controls 3:1. Outside Grist, the widget keeps its own theme.

A widget that styles with those variables changes look inside Grist with this release: check it in light and in dark. A colour written in its code (`bg-white`) doesn't follow: use the variable. To keep a colour of your own inside Grist, mark it `!important` in `src/index.css`. The variables hold whole colours: a widget that keeps bare channels in them (`--background: 0 0% 100%`, read as `hsl(var(--background))`) has to change its variables to whole colours, and `hsl(var(--background))` to `var(--background)`.

Nothing is drawn until Grist has sent its theme, a few milliseconds after the widget is ready, so no other colour shows first. A widget made before this release changes two of its files to take Grist's font and to show no white page first: see `create-grist-widget`'s notes. The emulator sends its theme before the options, as Grist does.
