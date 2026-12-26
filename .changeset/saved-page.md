---
"create-grist-widget": minor
---

A widget that a Grist document can hold, instead of its address, declares it in its `SPEC.md`: `saved: on a click` or `saved: by itself`. Its build then also writes `dist/saved.json`, the whole widget in one page, with its version and its sha256, and `create-grist-widget check` opens the widget from a document that holds it as well. That page can't fetch a file: a script loaded later (`lazy()`) or an image stops the build. The page keeps the widget's Content Security Policy, without `'self'`: it reaches only what the `SPEC.md` adds. A widget that declares nothing builds as before. Quotes around a `csp:` value in `SPEC.md` are now read as YAML reads them.
