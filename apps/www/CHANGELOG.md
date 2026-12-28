# www

## 0.18.0

### Minor Changes

- a04bb51: Each widget has one address for good, `/widgets/<slug>/v0/`, which opens its newest version. A document with an older address (a number, `latest`) opens it too, and keeps its columns and settings: there is nothing to change. If your organisation hosts its own copy of the widgets, the releases from this one on are at `<slug>/v0/` and need the folder `a/` beside them, and your server has to send `Access-Control-Allow-Origin: *`, without which a widget saved in its document never learns of a newer release: [what to do](https://gristwidgets.com/docs/use/organisations#if-your-copy-is-from-before-0180).

### Patch Changes

- 361c757: A widget whose address in the document is an older one (`/widgets/gantt/0.7.0/`, for example) no longer comes up blank now and then in Chrome and Edge until the page is reloaded.
- 2d069f7: Each widget is heavier to download the first time, by 57 KB at most. Most of what is added is in the 146 KB that the sixteen now share, downloaded once; the Chart builder, the Map and the Mermaid diagram have more of their own.
