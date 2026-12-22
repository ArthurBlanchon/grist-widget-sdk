---
"grist-widget-sdk": patch
---

Two helpers the catalog's widgets used are now the SDK's. `cellText(value, locale)` writes a decoded cell as text: a number and a date as the language writes them, a list joined with commas, a boolean as a check mark or nothing. `expectVolume(<App />, widget, demo)`, from `grist-widget-sdk/emulator/testing`, renders a widget on its demo data repeated to 5,000 rows, whatever it draws (one heading or a lone canvas is a rendered widget), and throws when it makes more than 3,000 DOM nodes, when it throws, or when it never renders; `VOLUME_NODES` and `VOLUME_TIMEOUT_MS` come with it.
