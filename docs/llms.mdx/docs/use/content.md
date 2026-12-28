# Install a widget (/docs/use)

A custom widget is a web page Grist shows in a section of your document.
Every widget in the [catalog](/widgets) installs the same way, in any
Grist: docs.getgrist.com, a self-hosted one, or Grist Desktop. The oldest
Grist supported is 1.7.10 (January 2026): there, a widget that needs a
link to another section can't tell you when it is missing.

## Add it to a document [#add-it-to-a-document]

1. On the widget's page in the [catalog](/widgets), copy its install URL.
   Try its demo first if you like: a real Grist runs in your browser, with
   a document made for the widget.
2. In your document, add a widget to a page (or change a section's
   widget), choose **Custom**, then **Enter Custom URL**, and paste.
3. Grist asks you to allow the access the widget declares: none, read its
   table, or full access to the document. The widget's page says which,
   and why.
4. Choose its columns. The Kanban board, the Gantt chart and the Chart builder
   propose them, on your own rows: check them, pick another where it is wrong,
   then click **Use these columns**. The Chart builder then asks for full
   access, for that one write, and gives it back. For another widget, map your
   columns in the creator panel, which marks the required ones.

A widget with settings has a gear, and an **Open configuration** button in
Grist's creator panel, which does nothing for a widget saved in the document.
The settings are saved with the section.

## Which URL, which version [#which-url-which-version]

A widget has one install URL, for good: `/widgets/<slug>/v0/`. It always
opens the newest version, with every fix and feature. Nothing in a new version
breaks your document (a column removed or retyped, more access asked), unless
a security fix requires it. Each widget's page lists its changes, and says so
when a fix takes something away: Document template 0.4.0 stopped loading
images from the web.

A document may still have an address of before, with a version in it
(`/widgets/<slug>/0.5.2/`) or `latest`. It opens the same newest version, with
its columns and settings: there is nothing to change.

## Saved in your document [#saved-in-your-document]

From Grist 1.7.22 on, a document can keep the widget itself, and not only its
address. The widget then works without our site.

- **Most widgets with full access save themselves** the moment you allow it, and
  say so. Those that propose their columns do it when you click **Use these
  columns**, the Chart builder included.
- **The Grouped view and the Record selector only read,** and so does a Chart
  builder set up in Grist's panel. Give them full access for a moment, and click
  **Save in the document** in their settings. They give it back.
- **A widget you installed before stays at its address** until you click that
  button. The end of its settings says where it is.
- **You choose its updates.** As it opens, it asks our site whether a newer
  version changes something in it. If so, a dot marks its gear, and the first line of its settings
  leads to the update. A switch in the settings turns this off.
- **To take it out of the document,** click **Return to its address** in the
  settings. Just after the save, Grist's Undo does it too. Do it before opening
  the document in an older Grist, which shows nothing in the widget's place.
- **It adds 300 to 500 KB to the document,** and up to three times that to its
  history, then again each time you save its settings. Change several settings,
  then save once.
- **Some things work differently there.** Its frame opens no tab: a click on
  a link copies its address, to paste in a new one. It also remembers nothing
  for you: the Kanban board opens each time without your search, your filter and
  the columns you collapsed. Its settings still say which are collapsed for
  everyone.

To keep a document on one release, choose **Save in the document** in the
widget's settings. It keeps that release without our site, and gets no fix,
security included, until someone installs a newer one. An organisation can also
[host its own copy](/docs/use/organisations#host-the-widgets-yourself).

## Stable and beta [#stable-and-beta]

Each widget's page says which of the two it is.

**Stable:** you can use it in a document that matters. In a real Grist, we
checked that:

- **An update doesn't break your document.** Documents set up with
  several of the widget's earlier releases, the first one included, open in
  the new one with their settings and their columns as they were. Opening them
  changes nothing, and saving the widget in them keeps all of it. How the
  widget looks can change.
- **A difficult table doesn't mislead you,** in the oldest Grist supported
  and in a current one, there also once the widget is saved in the document.
  Where the access rules hide a cell, a formula fails, or a text stands in the
  place of a date or a number, the widget shows it as Grist does, or leaves it
  out and says so. What you change is all it writes; when Grist refuses, it
  tells you.
- **It works in Chromium (Chrome, Edge), Firefox and WebKit,** Safari's
  engine. We haven't checked Safari itself, nor a real phone.

**Beta:** the widget works and is tested before each release, but we haven't
made these checks on it yet. Try it on a copy of a document that matters
first.

## Your data [#your-data]

- A widget reads only what Grist gives it for the access you allowed, and
  writes only through Grist, as you would.
- **No telemetry.** Each widget ships a Content Security Policy, and its
  page says which hosts, if any, it contacts (a map's tiles, for example). Saved
  in your document, it also asks our site for its newest version.
- **"Report a problem"** appears when a write fails or the widget stops
  working, and under the widget's settings. It opens a prefilled issue in a
  new tab; nothing is sent until you write and submit it yourself.

## Next [#next]

- [A self-hosted Grist](/docs/use/self-hosted): offer the whole catalog in
  its widget gallery.
- [For organisations](/docs/use/organisations): host the widgets yourself,
  what they do with data, and what keeps them available.
- [Build your own](/docs/quickstart): a widget of yours, made the same way.