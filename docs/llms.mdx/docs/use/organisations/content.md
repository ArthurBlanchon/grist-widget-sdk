# For organisations (/docs/use/organisations)

A catalog widget is a static web page: HTML, JavaScript, CSS and fonts,
with no server of its own. Grist shows it in a frame, in each user's
browser, and gives it the data of one section. This page is for whoever
answers for a Grist in an organisation.

## Where a widget is served from [#where-a-widget-is-served-from]

Each user's browser loads a widget's files from `gristwidgets.com`, or
from `arthurblanchon.github.io/grist-widget-sdk`, another host that serves
the same files under the same `/widgets/…` paths. Your Grist's server
contacts neither.

If your network reaches neither, or your policy wants every script served
from your own servers, host the widgets yourself.

## Host the widgets yourself [#host-the-widgets-yourself]

The newest release of every widget is a folder of static files that
depends on nothing outside it: its paths are relative, and it holds its own
copy of Grist's plugin API, its fonts and its Content Security Policy. The
`widgets-dist` branch of the repository keeps every release, as
`<slug>/<version>/`. Host the newest version of each widget: some early
versions load Grist's plugin API from `docs.getgrist.com`, and the first
ones have no Content Security Policy.

1. Copy the releases (about 330 MB on disk, every version of every widget):
   ```bash
   git clone --depth 1 --branch widgets-dist https://github.com/ArthurBlanchon/grist-widget-sdk.git grist-widgets
   ```
   For one widget, keep its folder alone.
2. Serve the folder with any static web server, over HTTPS when your Grist
   is.
3. A widget's URL is then `https://widgets.example.org/<slug>/<version>/`.
   Paste it as a custom widget's URL, or put it in the list of
   [your Grist's gallery](/docs/use/self-hosted) in place of each `url`.

Your copy changes only when you change it. To take a fix, run `git pull`,
try the new version, then point your documents to it. A folder name of
your own, such as `gantt/current/`, holding a copy of the version you
approved, moves every document that uses it at once: the same thing the
catalog's `/v<major>/` URLs do.

Some requests still leave your servers, each from the user's browser:

| Widget | Request |
| --- | --- |
| Map | The map's tiles, from `basemaps.cartocdn.com` and its subdomains |
| Mail merge | On a click, the e-mail (recipients, subject, text) opens in the user's mail application, or in Gmail or Outlook on the web when they chose it |
| Kanban board, Gantt chart | A link held in a cell opens in a new tab, when the user clicks it |
| Every widget | "Report a problem" opens a prefilled GitHub issue in a new tab, when the user clicks it |

## What a widget does with data [#what-a-widget-does-with-data]

- **It runs in the browser.** A widget reads what Grist gives it for the
  access level the user allowed (none, the section's table, or the whole
  document), and writes only through Grist, with that user's rights. Each
  widget's [catalog page](/widgets) says the access it asks for.
- **No telemetry,** no analytics and no account: the project receives
  nothing from a widget.
- **A Content Security Policy in each current release** keeps the page to
  its own files. Two needs go further: the map's tiles; your Grist's own
  API for the attachment viewer, the file uploader, the signature pad, and
  a row's files in the record editor, the Kanban board and the Gantt.
- **Nothing is fetched from a third party to run:** fonts and Grist's
  plugin API are in the release.

## What keeps them available [#what-keeps-them-available]

- **A release never changes.** Each one is built once. The catalog serves the
  newest of each major version: a fix is a new version; a breaking change is a new major version, at a
  URL of its own ([Which URL, which version](/docs/use#which-url-which-version)).
- **Every release is kept** in the `widgets-dist` branch, to host yourself
  if a document must stay on one. A current one
  comes with its changelog, the commit it was built from (`release.json`)
  and the notices of what it ships (`THIRD-PARTY-NOTICES.txt`).
- **Two hosts** serve the catalog, Cloudflare Pages and GitHub Pages: a
  widget installed from one works from the other, at the same path there.
- **MIT, source included.** Every widget is MIT-licensed, and its current
  release ships only dependencies under permissive licences (MIT, BSD,
  Apache-2.0, ISC and the like; OFL for fonts): you may copy, host and
  change them.

The project offers no support contract and no service-level commitment.
What protects a document is that none of the above depends on the
project: a copy you host keeps working for as long as your Grist shows
custom widgets.

## Next [#next]

- [Install a widget](/docs/use): one widget, in one document.
- [A self-hosted Grist](/docs/use/self-hosted): the whole catalog in its
  widget gallery.