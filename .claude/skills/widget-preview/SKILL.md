---
name: widget-preview
description: Show the maintainer a catalog widget's look while it is worked on, live in a claude.ai artifact (real Grist, grist-static), from a Claude session. Use when working on a widget's UI or UX, when asked to show, preview or let the maintainer see a widget, or to set up the preview artifact.
---

# The widget preview, in a claude.ai artifact

`pnpm preview` and its targets: [`scripts/preview/README.md`](../../../scripts/preview/README.md).
This skill is the `claude-artifact` target's workflow. It needs the
`Artifact` and `ArtifactData` tools. A preview is never a proof: a release
is still checked in a real Grist (`pnpm e2e:grist`, ADR 0002).

## Your own loop

`pnpm preview <widget>` (in the background) serves the widget at
`http://127.0.0.1:4173/`, rebuilt on each save; `pnpm preview:shots`
(with `CHROMIUM_PATH=/opt/pw-browsers/chromium` in a cloud session)
takes it light and dark, laptop and phone. Look at the screenshots before
sending anything.

## The artifact, once

One artifact shows every catalog widget. Ask the maintainer for its link
if the conversation has none; if they have none:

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

After every change to the widget's look, in the same step, without
being asked:

1. `pnpm preview <widget> --target claude-artifact` (`--all` in a new
   session, after a failed write, or on another machine's artifact).
2. Send each batch of `.preview/claude-artifact/batches.json`, in order:
   `ArtifactData`, action `batch`, the artifact's `url`, `writes` the
   batch as written. Never skip one: the next run counts it as sent.

The open page reloads the widget's frame alone, a second or two later;
another widget or demo document restarts Grist. Say in one line what
changed and what to look at.

A failed delete (a document already gone) changes nothing that matters:
carry on. A failed write: run again with `--all` and send that.
