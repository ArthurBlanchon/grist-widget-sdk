---
"create-grist-widget": patch
---

`check` and `demo` start their Grist with its automatic version check off. The pinned image checked for a newer Grist 20 seconds after it started. Once one was out, every page loaded after the answer showed an "outdated" banner, which shortened the widget's frame, so `check --baseline` could report a frame "resized" on a build that hadn't changed. It also means one outbound request fewer from your machine. Existing widgets get it with this release; nothing to do by hand.
