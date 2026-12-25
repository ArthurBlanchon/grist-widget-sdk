---
slug: mermaid-diagram
title: Mermaid diagram
category: visualisation
status: beta
access: read table
bundle-kb: 1650
---

# Mermaid diagram

## Job

People who document processes, plans or structures in Grist draw them
with Mermaid, the text-to-diagram language an AI writes easily. In cell
mode, the selected row's cell holds the Mermaid code and the widget draws
it. In rows mode, the widget draws a flowchart from the rows themselves:
an arrow from each row's From to its To, labelled by its Label.

Diagrams use Mermaid (MIT), in its strict security mode, coloured with
the shared theme.

## Columns

| Column | Type | Required | Use |
| --- | --- | --- | --- |
| Diagram | Text | no | cell mode: the Mermaid code |
| From | Any | no | rows mode, with To: where each row's arrow starts |
| To | Any | no | where it ends |
| Label | Any | no | the arrow's label |

The mode follows the mapping: rows mode when From and To are mapped,
otherwise cell mode.

## Access

`read table`: it only reads.

## Size

About 1.6 MB of JavaScript (gzip) in all, budget 1,650 KB: Mermaid's
every diagram type. A page loads only what its diagram needs: a
flowchart, the entry chunk (about 140 KB) and its own chunks.

## Acceptance criteria

- **AC-1** Given cell mode, the selected row's Mermaid code is drawn; a
  flowchart's links (`click A href "…"`) open in a new tab.
- **AC-2** Given rows mode, a flowchart is drawn with a node per value of
  From and To, and an arrow per row, labelled with its Label, each written
  as Grist shows it (`2026-01-05 2:30pm`, `CENSORED`, `#DIV/0!`).
- **AC-3** Given a value in From, To or Label with Mermaid syntax in it,
  it is drawn as text, never read as Mermaid.
- **AC-4** Given Mermaid code with an error, the widget says what Mermaid
  reports.
- **AC-5** Given any diagram, Mermaid runs in its strict security mode
  (labels sanitised, no click handlers), with the Dagre layout locked: a
  diagram's front matter can't switch it to ELK.
- **AC-6** Given the shared theme, the diagram's colours come from it, read
  again when Grist switches between light and dark.
- **AC-7** Given a drawn diagram, Download saves it as an SVG file.
- **AC-8** Given nothing to draw (nothing mapped, no row selected, an
  empty cell), the widget says what to do; given a hidden cell or an error,
  it says so.
- **AC-9** Given a browser that prefers French, the widget's text is in
  French.
  (no test: copy, and the language is picked once for every widget, a
  French dictionary missing a key failing the typecheck; proof:
  `packages/core/tests/app/messages.test.tsx` and
  `widgets/_shared/i18n.test.ts`)
- **AC-10** Given a diagram larger than the panel, it can be reached with
  Tab and scrolled from the keyboard, with a visible focus ring.
- **AC-11** Given more rows than a diagram can hold (Mermaid draws at most
  500 arrows and 50,000 characters), rows mode draws the first rows that
  fit and says how many of how many are drawn, never Mermaid's error.

## Standard criteria

The same in every catalog widget ([ADR 0018](../../docs/decisions/0018-standard-criteria.md)).

- **AC-volume** Given 5,000 rows, the widget renders them with at most 3,000 DOM nodes.
- **AC-keyboard** Tab reaches the widget's controls without getting stuck, and the page passes axe after it.
- **AC-narrow** The widget fits a 320 px side panel and a 1,280 px page, without scrolling sideways.
- **AC-readonly** On a document open read-only, the widget shows its data, and if it writes, it says why it can't.

## Out of scope

- Editing the code in the widget: the Grist cell is the editor.
- Diagrams other than flowcharts generated from rows.
- The ELK layout (Mermaid 12's default, `layout: elk`, `flowchart-elk`):
  elkjs's licence (EPL-2.0 or GPL-3.0) is off the catalog's allow list
  (ADR 0015). Every diagram is laid out by Dagre, even one whose front
  matter asks for ELK.

## Demo data

Processes: a few rows of Mermaid code (a flowchart, a sequence diagram,
a Gantt), and a table of steps with From and To for rows mode.
