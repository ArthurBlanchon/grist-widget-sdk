---
name: widget-preview
description: Show the maintainer a catalog widget while it is worked on, live in a document of a real Grist or in a claude.ai artifact, from a Claude session. Use when working on a widget's UI or UX, when asked to show, preview or let the maintainer see a widget, or to set up the preview.
---

# The widget preview

After each change to a widget's look or behaviour, show it, without being
asked: in the preview document when `GRIST_PREVIEW_DOC` is set or the
maintainer gives a link, in the artifact when not. A preview is never a proof:
a release is still checked in a real Grist (`pnpm e2e:grist`, ADR 0002).
Every target: [`scripts/preview/README.md`](../../../scripts/preview/README.md).

## In a Grist document

The key is `GRIST_API_KEY`, or one that the environment's proxy adds: never
print it, and ask for one only once Grist has refused.

1. After `pnpm install`, `pnpm preview <slug> --target grist`, in the
   background (`--doc <link>` without `GRIST_PREVIEW_DOC`). The widget has to
   be on a page of the document already. After a change to the SDK, build it.
2. After each save, read what it says: `written`, with the page's link, or why
   not. Every open tab shows the widget a few seconds later.
3. Look at it yourself: `pnpm preview:shots <the page's link>` (with
   `CHROMIUM_PATH=/opt/pw-browsers/chromium` in a cloud session) takes it
   light and dark, laptop and phone.
4. Give the maintainer the page's link, once, and say in one line what changed
   and what to look at. A state the document can't show: `Alone`, below.
5. At the end, stop it. For a change that isn't kept, run it once more from
   `main`, with `--once`.

Only a document made for previews, no other of the account: the README says
what it changes there.

## Alone

`pnpm preview <widget>`, in the background, serves the widget on its demo
document at `http://127.0.0.1:4173/`; `pnpm preview:shots` takes it.

## The artifact, once

Without a document, or for a widget one can't hold, with the `Artifact` and
`ArtifactData` tools. One artifact shows every widget. Ask the maintainer for
its link; if they have none:

1. `pnpm preview <widget> --target claude-artifact --page`: the page and
   `.preview/claude-artifact/files-1.json` (more files if it says so).
2. Publish `.preview/claude-artifact/page/index.html` with `root` that
   folder, `files` the list of `files-1.json`'s keys (`[{"path": ...}]`),
   `capabilities: {"db": {}}`. A second files list goes in a second
   publish to the same `url`.
3. Give the maintainer the link.

Republish the page only when `claude-artifact.html` or grist-static changes.

## The artifact, at each change

1. `pnpm preview <widget> --target claude-artifact`.
2. Send each batch of `.preview/claude-artifact/batches.json`, in order:
   `ArtifactData`, action `batch`, the artifact's `url`, `writes` the
   batch as written. Never skip one: the next run counts it as sent.

The open page reloads the widget's frame a second or two later. Say in one
line what changed and what to look at.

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
