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
- **A fourth, `__columns`,** holds, for a widget that only reads, the labels
  and formats of its columns of numbers, which Grist tells only to full
  access. The writes that take that access for a moment keep them: the columns
  proposed at first, the save in the document, the return to the address.
  Hidden and kept in the same way. Grist sends a widget's options to everyone
  who can open the document, even someone its page and its table are hidden
  from. So a column that an access rule can hide from anyone isn't kept, nor
  any column when the person who writes isn't shown the rules. One case
  remains: a rule added later. The id, label and format of the column it hides
  can be read in the options until the next of these writes, never its values.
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
