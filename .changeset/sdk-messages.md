---
"grist-widget-sdk": patch
"create-grist-widget": patch
---

`defineMessages()`, `useMessages()` and `useWidgetLanguage()`: a widget's own texts in each language it ships, in the language the SDK's screens and alerts already follow (the first of the person's browser languages that the declaration lists in `languages`). Every language has the same keys, checked by TypeScript; `{name}` placeholders; plural forms by the browser's `Intl.PluralRules` (`{ one: "{n} file", other: "{n} files" }`, chosen from the number `n`, which is written as the language writes numbers). No dependency. `useWidgetLanguage()` gives the language tag, for `Intl` formats or a translation library the widget brings itself.

The template's `AGENTS.md` says so. Existing widgets have nothing to change.
