# 0017. Widget options carry the version that wrote them

- **Status:** accepted; amended by [ADR 0030](../history/decisions/0030-process-and-releases.md):
  a `migrate` that reads options differently merges as the agents',
  named by its release review
- **Date:** 2026-11-15

## Context

A widget's options live in the document, with its section, for years; the
widget that reads them changes. The plan to 0.8.0 (M4) asked for options
that evolve: `optionsVersion` and `migrate` in the declaration. Two facts
from grist-core shaped the design:
- a widget's `setOptions` is a draft of the section (`activeCustomOptions`):
  its menu shows Save and Revert until someone saves;
- a section keeps its options when its widget's URL changes, so the
  options of one widget, or of another version of it (`/dev/`, another
  major), can reach another.

## Decision

- **A reserved key, `__version`,** holds the version the options were
  written under. The SDK hides it from the widget. It is a format stored in
  documents, shared by every widget that declares `optionsVersion`:
  renaming it means migrating every document.
- **A second one, `__theme`,** holds the document's theme
  ([ADR 0008](./0008-shared-design-system.md)), in every widget. The SDK
  hides it too, and every write of the widget keeps it, a reset included.
- **A third, `__updates`,** is `false` once someone asks that a widget saved in
  the document doesn't say when a newer version is out. Hidden and kept in the
  same way.
- **A fourth, `__columns`,** holds the labels and number formats of the columns
  mapped to a widget that only reads: Grist tells them only to full access,
  which its first choice of columns, its save and its return take for a moment.
  A save or a return notes nothing for a widget that never calls
  `listColumns()`. Hidden and kept in the same way. Everyone who can open the document can read
  a widget's options, and so can anyone with the link of a form it publishes.
  So a column that an access rule can hide from someone isn't kept, nor any
  while a form is published or when the person who saves isn't shown the rules.
  After a rule or a form is added, until the next save, the ids of the table
  and the column, the label and the number format stay readable, never the
  values.
- **Migrated on read, never written on load.** Options under an older
  version reach `widgetOptions` through `migrate`, in memory, on every read.
  The widget's own writes carry the current version; a patch merges into
  the migrated options.
- **Unversioned options count as version 1.** From version 2, `migrate` is
  required, and checks the options' shape rather than trust the version.
- **Never written over when unreadable:** options from a newer version,
  options `migrate` couldn't migrate (it threw, or returned no plain
  object), or a version that isn't an integer from 1. `optionsIssue` says
  why, and the writes reject; `setWidgetOptions({})` resets them.
- **A widget that declares no version** reads and writes its options
  untouched, `__version` included.

## Consequences

- A widget's options panel shows `optionsIssue` and leaves its settings
  read-only while it is set.
- Moving a section to an older version of its widget leaves its options
  read-only there until reset: nothing older overwrites newer.
- The options of another widget that reach a section are migrated as this
  widget's own: they carry no widget identity. A later version may add one.
- A catalog widget that adopts a `migrate` changing how its options are
  read is no longer "options read as before" (ADR 0012): its pull request
  needs the maintainer's go.
