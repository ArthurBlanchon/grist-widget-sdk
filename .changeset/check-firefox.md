---
"create-grist-widget": minor
---

`check --browser firefox` opens Grist and the widget in Firefox instead of Chromium, with every option but `--baseline` (whose comparison is Chromium's pixels). Chromium stays the default: existing widgets and their CI are unchanged. Run `pnpm exec playwright install firefox` before the first Firefox check.
