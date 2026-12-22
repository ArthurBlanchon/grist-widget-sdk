# Install a widget (/docs/use)

A custom widget is a web page Grist shows in a section of your document.
Every widget in the [catalog](/widgets) installs the same way, in any
Grist: docs.getgrist.com, a self-hosted one, or Grist Desktop.

## Add it to a document [#add-it-to-a-document]

1. On the widget's page in the [catalog](/widgets), copy its install URL.
   Try its demo first if you like: a real Grist runs in your browser, with
   a document made for the widget.
2. In your document, add a widget to a page (or change a section's
   widget), choose **Custom**, then **Enter Custom URL**, and paste.
3. Grist asks you to allow the access the widget declares: none, read its
   table, or full access to the document. The widget's page says which,
   and why.
4. In the creator panel, map your columns to the ones the widget asks for.
   Until the required ones are mapped, the widget asks you to map them;
   the creator panel marks which are required.

A widget with settings has an **Open configuration** button in the creator
panel: the settings are saved with the section.

## Which URL, which version [#which-url-which-version]

| URL | What it serves |
| --- | --- |
| `/widgets/<slug>/v<major>/` | **The install URL.** The newest release of that major version: every fix and feature, never a breaking change |
| `/widgets/<slug>/<version>/` | One release, never rebuilt, and never fixed, security fixes included: only for a document that must never change |

A breaking change (a column removed or retyped, more access asked) comes as
a new major version, at a URL of its own. A document keeps the major it
was set up with until you paste the new URL; Grist then asks for the
columns and options again. Each widget's page lists its changes.

## Your data [#your-data]

- A widget reads only what Grist gives it for the access you allowed, and
  writes only through Grist, as you would.
- **No telemetry.** Each widget ships a Content Security Policy, and its
  page says which hosts, if any, it contacts (a map's tiles, for example).
- **"Report a problem"** appears when a write fails or the widget stops
  working. It opens a prefilled issue in a new tab; nothing is sent until
  you write and submit it yourself.

## Next [#next]

- [A self-hosted Grist](/docs/use/self-hosted): offer the whole catalog in
  its widget gallery.
- [For organisations](/docs/use/organisations): host the widgets yourself,
  what they do with data, and what keeps them available.
- [Build your own](/docs/quickstart): a widget of yours, made the same way.