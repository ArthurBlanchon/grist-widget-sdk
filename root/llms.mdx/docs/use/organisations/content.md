# For organisations (/docs/use/organisations)

A catalog widget is a static web page: HTML, JavaScript, CSS and fonts,
with no server of its own. Grist shows it in a frame, in each user's
browser, and gives it the data of one section. This page is for whoever
answers for a Grist in an organisation.

## Where a widget is served from [#where-a-widget-is-served-from]

Each user's browser loads a widget's files from `gristwidgets.com`, or
from `arthurblanchon.github.io/grist-widget-sdk`, another host that serves
the same files under the same `/widgets/…` paths. Your Grist's server
contacts neither. If it has no internet access, its widget gallery needs
[one more setting](/docs/use/self-hosted#when-grists-server-has-no-internet-access).

A widget [saved in its document](/docs/use#saved-in-your-document) comes with
it, from your Grist. The browser then only asks that host for the widget's
newest version, and the widget works without an answer.

If your network reaches neither, or your policy wants every script served
from your own servers, host the widgets yourself.

## Host the widgets yourself [#host-the-widgets-yourself]

The `widgets-dist` branch of the repository holds the newest release of every
widget: static files that depend on nothing outside the branch. Their paths are
relative, and Grist's plugin API, the fonts and each page's Content Security
Policy are in them.

1. Copy the branch:
   ```bash
   git clone --depth 1 --branch widgets-dist https://github.com/ArthurBlanchon/grist-widget-sdk.git grist-widgets
   ```
2. Serve the folder with any static web server, over HTTPS when your Grist
   is. Have it send `Access-Control-Allow-Origin: *` with every file (in nginx,
   `add_header Access-Control-Allow-Origin *;`): without it, a widget saved in
   its document can't read your copy, so it never learns of a newer release.
3. A widget's URL is then `https://widgets.example.org/<slug>/v0/`.
   Paste it as a custom widget's URL, or put it in the list of
   [your Grist's gallery](/docs/use/self-hosted) in place of each `url`.

| In the folder | What it is |
| --- | --- |
| `<slug>/v0/` | A widget's page: its newest release, which the next one replaces |
| `a/` | The scripts, styles and fonts the widgets share. Every page loads its own from there, as `../../a/…`: keep it beside the widgets' folders, even to host one widget |
| `<slug>/<version>/` | The releases before 0.18.0, about 330 MB in all. Only a document that names one needs it |

Your copy changes only when you change it. `git pull` brings the newest
release, and every document at a `v0/` address opens it from then on. A widget
[saved in its document](/docs/use#saved-in-your-document) from your copy asks
your server, and nobody else: once you have pulled a release, it tells whoever
can install it. To try a release first, pull in a second copy. To go back to the
one you had:

```bash
git reset --keep ORIG_HEAD
```

Some requests still leave your servers, each from the user's browser:

| Widget | Request |
| --- | --- |
| Map | The map's tiles, from `basemaps.cartocdn.com` and its subdomains |
| Mail merge | On a click, the e-mail (recipients, subject, text) opens in the user's mail application, or in Gmail or Outlook on the web when they chose it |
| Kanban board, Gantt chart | A link held in a cell opens in a new tab, when the user clicks it |
| Every widget | "Report a problem" opens a prefilled GitHub issue in a new tab, when the user clicks it |

### If your copy is from before 0.18.0 [#if-your-copy-is-from-before-0180]

Each release then had a folder of its own, and your documents name one:
`https://widgets.example.org/gantt/0.8.0/`. That folder stays as it is, and so do
your documents, without any later fix. The first releases also load Grist's
plugin API from `docs.getgrist.com`, and have no Content Security Policy.

To have those documents follow the newest release:

1. Run `git pull`, and check that your server gives the files of `a/`.
2. For each folder a document names, put a link to `v0` in its place:
   ```bash
   rm -r gantt/0.8.0 && ln -s v0 gantt/0.8.0
   ```
   The documents keep their address, their columns and their settings. Without
   links on your server, copy `gantt/v0/` there, again after each pull. A
   folder with a name of your own, such as `gantt/current/`, takes the same.

Pasting the new address in a document works too, but Grist then asks for its
columns and its settings again.

## What a widget does with data [#what-a-widget-does-with-data]

- **It runs in the browser.** A widget reads what Grist gives it for the
  access level the user allowed (none, the section's table, or the whole
  document), and writes only through Grist, with that user's rights. Each
  widget's [catalog page](/widgets) says the access it asks for.
- **No telemetry,** no analytics and no account: a widget asks the project's
  site for its own files and its list of versions, and sends it nothing.
- **A Content Security Policy in each current release** keeps the page to
  its own files. Two needs go further. The map loads its tiles from
  CARTO. The attachment viewer, the file uploader, the signature pad, the
  record editor, the Kanban board and the Gantt read or add a row's files
  through your Grist's API. For these six, the policy allows any web
  server, because no build can know your Grist's address; the widget calls
  only your Grist. Saved in its document, any widget also calls the site it
  came from, for its list of versions and its updates.
- **Nothing is fetched from a third party to run:** fonts and Grist's
  plugin API are in the release.

## What keeps them available [#what-keeps-them-available]

- **One address per widget, for good.** It serves the newest release: a fix
  reaches every document that opens it, and nothing breaks one unless a security
  fix requires it ([Which URL, which version](/docs/use#which-url-which-version)).
  A widget [saved in its document](/docs/use#saved-in-your-document) keeps its
  version until someone updates it.
- **Every release is kept** in the history of the `widgets-dist` branch, one
  commit each. A document that must stay on one can hold the widget itself, or
  open it from a copy you host. A widget comes
  with its changelog, the commit it was built from (`release.json`) and the
  notices of what it ships (`THIRD-PARTY-NOTICES.txt`).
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