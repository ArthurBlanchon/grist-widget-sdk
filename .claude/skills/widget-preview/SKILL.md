---
name: widget-preview
description: Show the maintainer a catalog widget while it is worked on, live in a document of a real Grist or in a claude.ai artifact, from a Claude session. Use when working on a widget's UI or UX, when asked to show, preview or let the maintainer see a widget, or to set up the preview.
---

# The widget preview

`pnpm preview` and its targets: [`scripts/preview/README.md`](../../../scripts/preview/README.md).
Show the widget in a Grist document when there is one for previews and a key
for its Grist; in the artifact when there isn't. A preview is never a proof:
a release is still checked in a real Grist (`pnpm e2e:grist`, ADR 0002).

## Your own loop

`pnpm preview <widget>` (in the background) serves the widget at
`http://127.0.0.1:4173/`, rebuilt on each save; `pnpm preview:shots`
(with `CHROMIUM_PATH=/opt/pw-browsers/chromium` in a cloud session)
takes it light and dark, laptop and phone. Look at the screenshots before
sending anything.

## In a Grist document

The maintainer gives the document's link. The key is `GRIST_API_KEY`, or one
the environment's proxy adds: never print it.

1. `pnpm preview <widget> --target grist --doc <link>`, in the background.
   The widget has to be on a page of the document already.
2. After each save, read what it says: `written`, or why not. Every open tab
   shows the widget a few seconds later.
3. Say in one line what changed and what to look at.

Never in a document that people use: the README says what it changes there.

## The artifact, once

Without a document, or for a widget one can't hold. It needs the `Artifact`
and `ArtifactData` tools. One artifact shows every catalog widget. Ask the
maintainer for its link if the conversation has none; if they have none:

1. `pnpm preview <widget> --target claude-artifact --page`: the page and
   `.preview/claude-artifact/files-1.json` (more files if it says so).
2. Publish `.preview/claude-artifact/page/index.html` with `root` that
   folder, `files` the list of `files-1.json`'s keys (`[{"path": ...}]`),
   `capabilities: {"db": {}}`. A second files list goes in a second
   publish to the same `url`.
3. Give the maintainer the link. The page waits for a widget.

Republish the page only when `claude-artifact.html` or grist-static
changes: every open view reloads.

## Each change the maintainer should see

After every change to the widget's look, in the same step, without being
asked:

1. `pnpm preview <widget> --target claude-artifact`. It builds apart from
   the local preview's folder, so both run side by side. Each edit sends
   the widget's whole script again (a big widget is several batches).
2. Send each batch of `.preview/claude-artifact/batches.json`, in order:
   `ArtifactData`, action `batch`, the artifact's `url`, `writes` the
   batch as written. Never skip one: the next run counts it as sent.

The open page reloads the widget's frame alone, a second or two later;
another widget or demo document restarts Grist. Say in one line what
changed and what to look at.

## Clearing what is left

A new session, or a batch that failed (a failed batch writes nothing):

1. Run with `--all` and send its batches: everything, deleting nothing.
2. `ArtifactData` `list` of `preview-builds`, then of `preview-chunks`
   (`query.limit` 1000, following `next_cursor`; `out_dir` one new
   folder for both).
3. `pnpm preview <widget> --target claude-artifact --prune <that folder>`,
   and send its batches: it deletes what the newest build doesn't use.

## What it can't show

What the widget fetches at run time (a file in `public/`, a worker) is
named by the run and not sent; nor can the page fetch what the artifact's
viewer refuses, such as a map's tiles. Show those parts with the local
target's screenshots instead.
