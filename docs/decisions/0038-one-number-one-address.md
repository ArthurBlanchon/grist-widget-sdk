# 0038. One number for everything, one address per widget

- **Status:** accepted
- **Date:** 2026-12-26
- **Supersedes:** [0009](../history/decisions/0009-install-urls.md),
  [0013](../history/decisions/0013-widget-channels.md),
  [0014](../history/decisions/0014-catalog-lists.md) and
  [0025](../history/decisions/0025-widget-hosting-growth.md)

## Context

The site, the two npm packages and each of the sixteen widgets had a number
of their own. A release was prepared twice, by two skills, in two pull
requests with two reviews, and what a widget's users had to be told was
gathered from the log on that day.

A widget's address followed its major version, so that a version that breaks
documents would open at an address of its own. In two months no widget needed
one. A document can now hold its widget too, and someone installs a newer
version by hand: it doesn't need an address to stay on a version.

## Decision

1. **One number,** for the site, the SDK, the CLI and every widget. Its middle
   part rises when the SDK breaks something for the people who write widgets;
   anything else raises the last. A changelog says "No changes in this
   release." for a number that its package only follows.
2. **A change brings its words,** a widget's as the SDK's: a changeset, written
   for the people who use it.
3. **One release:** one pull request and one review. It always publishes the
   site with the widgets, and goes to npm only when the SDK or the CLI changed,
   both then. So npm skips the numbers that had nothing for it.
4. **A widget has one address, for good:**
   `https://gristwidgets.com/widgets/<slug>/v0/`, with the github.io copy beside
   it. `v0` is a name, which no version moves. It serves the newest version:
   every fix, and nothing that breaks a document. A slug never changes.
5. **The day a widget has to break the documents that use it,** its `SPEC.md`
   says its major (`major: 1`) and it opens at `/v1/`, while `/v0/` keeps the
   last version that suits them. Nothing is built for that day before it.
6. **An address pasted before,** `/<version>/` or `/latest/`, opens the newest
   version. To stay on one, a document holds its widget, or an organisation
   hosts a copy. `/dev/`, on `dev.gristwidgets.com`, serves `main`: never an
   install URL.
7. **The catalog's lists** come from the widgets' folders
   (`scripts/widgets/catalog.mjs`): `/widgets/catalog.json` for tools, and
   `/widgets/grist-widgets.json` for the gallery of a self-hosted Grist, where a
   widget's id is `@grist-widgets/<slug>/v0`. Grist keeps that id in the
   document, without the address, and looks it up in the list at each load. So
   an id stays in the list for good, and a retired widget keeps its folder
   (`status: retired`): without them its documents show nothing.
8. **A document holds its widget when it can** (`saved:` in the `SPEC.md`): one
   that needs full access saves itself when it is given it, one that only reads
   on a click, and one that proposes its columns as it keeps them. So nothing
   changes in a document until someone there asks for it, a security fix
   included, and the widget says when a version is out. Five stay at their
   address: what they do is refused in a document's frame (Attachment viewer's
   PDF, Document template's print, Mail merge's window), or their page loads
   parts later (Map, Mermaid diagram).

Not taken:
- **a number per widget:** it says at a glance which one changed, as its
  changelog does, for sixteen numbers to choose at each release of what is
  built from one tree;
- **the packages numbered apart:** two releases to prepare again;
- **an address that follows the number:** the SDK's 1.0 would move sixteen
  addresses for a reason that isn't theirs.

## Consequences

- A release that changes one widget raises the number of the others. Their
  copies saved in a document aren't told: `versions.json` names the last version
  whose changelog says something of the widget (`changed`).
- A Grist's administrator is told to keep a copy of the list in a plugin.
  `GRIST_WIDGET_LIST_URL` takes one address and replaces Grist Labs' list, and
  every gallery widget goes blank when it can't be reached. A copy that ages
  only misses new widgets and columns.
- When the newest version is bad, the site has no older one to go back to: the
  next publication corrects it. A document that holds its widget isn't touched.
- The widgets are built together and share their files, in `/widgets/a/`, each
  named by its content. A file stays there for good, since a page opened before
  may still load it: about half a megabyte more when the SDK changes.
- `widgets-dist` holds what the site serves of the widgets, never rebuilt. CI
  compares with it, an organisation copies it, and its history keeps every
  release.
- Everything depends on the domain: it renews by itself for years, is locked at
  the registrar, and its accounts use two-factor authentication.
