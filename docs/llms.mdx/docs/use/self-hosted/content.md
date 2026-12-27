# A self-hosted Grist (/docs/use/self-hosted)

Any Grist from 1.7.10 on can use a catalog widget by its URL
([Install a widget](/docs/use)).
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

Each widget in the list is at its install URL, `/widgets/<slug>/v0/`, which
always opens [the newest version](/docs/use#which-url-which-version). Your copy
of the list never goes stale for the documents that use it; download it again
to offer a new widget.

The list also says which columns each widget needs, and their types. In
Grist's full edition, the Assistant and the AI tools connected to its MCP
server read them, to add a widget and map its columns. An older copy of
the list may lack them: download it again to get them, and whenever a
widget's columns change.

<Callout type="warn">
`GRIST_WIDGET_LIST_URL` also takes a list, but it **replaces** Grist Labs'
own. Every document that uses one of their widgets (Calendar, Map,
Markdown…) would show a blank section: Grist finds those widgets by their
id in that list.
</Callout>

The same list, with the github.io install URLs, is at
`https://arthurblanchon.github.io/grist-widget-sdk/widgets/grist-widgets.json`.

## When Grist's server has no internet access [#when-grists-server-has-no-internet-access]

Grist's server also reads Grist Labs' own list, from GitHub. When it can't,
the gallery shows an error and no widget, not even the catalog's, and every
section that uses a widget from the gallery stays empty. Set this variable
(Grist 1.1.10 or later), and restart Grist:

```bash
GRIST_WIDGET_LIST_URL_OPTIONAL=true
```

Grist then does without the list it can't read: the gallery offers the
catalog, and its widgets work. Only Grist Labs' own are missing.

Some firewalls drop a request without an answer. Grist then waits for more
than two minutes, again and again, and the widgets wait with it. In that
case, set the list's address to nothing instead: Grist no longer looks for
it.

```bash
GRIST_WIDGET_LIST_URL=
```

Each user's browser still loads a widget's files from its URL in the list.
If your users can't reach `gristwidgets.com` either,
[host the widgets yourself](/docs/use/organisations#host-the-widgets-yourself).