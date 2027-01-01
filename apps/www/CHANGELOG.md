# www

## 0.20.0

No changes in this release.

## 0.19.1

### Patch Changes

- 2b3c6c1: The copy that an organisation makes to host the widgets itself is far lighter: 17 MB where it had 360. In the `widgets-dist` branch, the folder of each release before 0.18.0 is now a link to the newest one, and its files stay in the branch's history. If your documents open such a folder from your copy, [read this before your next `git pull`](https://gristwidgets.com/docs/use/organisations#if-your-copy-is-from-before-0180).

## 0.19.0

### Minor Changes

- 3a84bd8: The Kanban board, the Gantt chart and the Chart builder are stable: you can use them in a document that matters. [What that means, and what we checked](https://gristwidgets.com/docs/use#stable-and-beta). The other widgets stay in beta.

### Patch Changes

- 8742980: A widget opened at its address on gristwidgets.com no longer asks, four hours later, whether each of its files has changed: your browser keeps them for a year, and downloads only those a release changes.

## 0.18.0

### Minor Changes

- a04bb51: Each widget has one address for good, `/widgets/<slug>/v0/`, which opens its newest version. A document with an older address (a number, `latest`) opens it too, and keeps its columns and settings: there is nothing to change. If your organisation hosts its own copy of the widgets, the releases from this one on are at `<slug>/v0/` and need the folder `a/` beside them, and your server has to send `Access-Control-Allow-Origin: *`, without which a widget saved in its document never learns of a newer release: [what to do](https://gristwidgets.com/docs/use/organisations#if-your-copy-is-from-before-0180).

### Patch Changes

- 361c757: A widget whose address in the document is an older one (`/widgets/gantt/0.7.0/`, for example) no longer comes up blank now and then in Chrome and Edge until the page is reloaded.
- 2d069f7: Each widget is heavier to download the first time, by 57 KB at most. Most of what is added is in the 146 KB that the sixteen now share, downloaded once; the Chart builder, the Map and the Mermaid diagram have more of their own.
