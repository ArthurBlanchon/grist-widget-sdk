---
"www": minor
---

Each widget has one address for good, `/widgets/<slug>/v0/`, which opens its newest version. A document with an older address (a number, `latest`) opens it too, and keeps its columns and settings: there is nothing to change. If your organisation hosts its own copy of the widgets, the releases from this one on are at `<slug>/v0/` and need the folder `a/` beside them, and your server has to send `Access-Control-Allow-Origin: *`, without which a widget saved in its document never learns of a newer release: [what to do](https://gristwidgets.com/docs/use/organisations#if-your-copy-is-from-before-0180).
