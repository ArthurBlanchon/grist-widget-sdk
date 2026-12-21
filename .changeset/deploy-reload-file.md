---
"create-grist-widget": patch
---

The dev channel's reload is a script file the deployed page loads (`dev/dev-reload.js`), where `grist-widget-deploy` wrote an inline script into `dev/index.html`. A page whose Content Security Policy refuses inline scripts keeps reloading on each push to `dev`. Existing widgets get it with the dependency update; there is nothing to change.
