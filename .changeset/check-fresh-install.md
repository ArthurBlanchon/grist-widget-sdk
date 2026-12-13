---
"create-grist-widget": minor
---

`check --standard` adds a fresh install: the widget on a page of its own, with no access granted, no column mapped, no options and nothing linked. The check accepts its access request and maps each required column in Grist's own creator panel, as a person does. It checks that Grist's notice and the SDK's mapping screen show while a column is unmapped, and that the widget renders once mapped. Then it clicks Grist's "Open configuration" and checks that the SDK's Settings view opens for a widget that exports `Settings`. Screenshots: `<name>-fresh.png`, `<name>-fresh-settings.png`. A run without `--standard` is unchanged.
