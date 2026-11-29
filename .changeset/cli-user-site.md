---
"create-grist-widget": patch
---

The deploy refuses a repository named `<owner>.github.io`. That repository is the account's own GitHub Pages site, served at the domain's root. The deploy builds under `/<repo>/…` and writes a root page, which would replace the account's home page. `grist-widget-deploy plan` now stops before any build, with a message saying to give the widget a repository of its own, and `release-check` and `verify-release --pages` refuse such a repository too. Any other name, `someone.github.io` under another account included, works as before.

Existing widgets have nothing to do: the check comes with `create-grist-widget` itself.
