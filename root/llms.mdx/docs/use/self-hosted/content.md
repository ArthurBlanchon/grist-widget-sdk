# A self-hosted Grist (/docs/use/self-hosted)

Any Grist can use a catalog widget by its URL ([Install a widget](/docs/use)).
A self-hosted Grist can also list the whole catalog in its custom widget
gallery.

## Add the catalog to the gallery [#add-the-catalog-to-the-gallery]

A self-hosted Grist can offer the catalog in its custom widget gallery,
next to Grist Labs' own widgets. Add it as a plugin:

1. Set `GRIST_USER_ROOT` to a directory Grist keeps (in Docker, a mounted
   volume such as `/persist`), and create `plugins/grist-widgets` in it.
2. Save the catalog's list there as `widgets.json`:
   ```bash
   curl -o widgets.json https://gristwidgets.com/widgets/grist-widgets.json
   ```
3. Next to it, write `manifest.yml`:
   ```yaml
   name: grist-widget-sdk catalog
   components:
     widgets: widgets.json
   ```
4. Restart Grist.

Each widget in the list is at its install URL,
`/widgets/<slug>/v<major>/`: it takes that major version's fixes and
features, and no breaking change unless a security fix requires one. Your copy of the list never goes stale
for the documents that use it; download it again to offer a widget's new
major version, or a new widget.

A document that added a widget from the gallery stays on its major version.
To move it to a new one, pick the widget again in the gallery: Grist then
asks for its columns and options again.

<Callout type="warn">
`GRIST_WIDGET_LIST_URL` also takes a list, but it **replaces** Grist Labs'
own. Every document that uses one of their widgets (Calendar, Map,
Markdown…) would show a blank section: Grist finds those widgets by their
id in that list.
</Callout>

The same list, with the github.io install URLs, is at
`https://arthurblanchon.github.io/grist-widget-sdk/widgets/grist-widgets.json`.