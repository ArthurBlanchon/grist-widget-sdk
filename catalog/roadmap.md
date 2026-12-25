# Catalog roadmap: the first list

> **Status: agreed with the maintainer on 2026-11-14.** This is step F3's
> list in the [widget factory plan](../docs/history/2026-11-14-widget-factory-plan.md):
> what the factory builds first, in which order, and why.
>
> Each entry below seeds that widget's `SPEC.md`. When a widget is built,
> its `SPEC.md` becomes the source of truth and the entry here shrinks to a
> link.

The list comes from the maintainer's research of 2026-11-14 on:
- the Grist community forum, with view counts noted that day;
- Grist's official widget manifest (27 widgets);
- Grist's newsletters and issues;
- the views and extensions of twelve comparable tools (Airtable, Notion,
  Baserow, NocoDB, Teable, SeaTable, Smartsheet, Coda, Glide, Softr,
  Retool, Appsmith).

The demand figures quoted are forum views: relative signals, not usage
counts.

## What it found, in short

- **The four strongest needs** are planning (Gantt or timeline: threads of
  2,549 and 3,734 views), Kanban (1,742), attachments (710), and producing
  documents (PDF, DOCX).
- **Grist has none of them natively.** It has no Kanban, Gantt, gallery,
  pivot or printing. Its official gallery covers the map and a few fixed
  documents (invoices, labels).
- **Every comparable tool has the same base:** Kanban, calendar, gallery,
  form and timeline. After it come the map, the chart, document layout,
  pivot and org chart.
- **The community already fills most gaps,** but with isolated widgets:
  uneven quality, no tests, tried on the hosted service only, published on
  personal pages, with code that can change after review. What the factory
  adds is less the ideas than **reliability**:
  - tests against a real Grist;
  - self-hosted Grist supported;
  - the lowest access level that works;
  - fixed versions.

## Rules every widget follows

- **One design system: shadcn/ui.**
  - Widgets build their UI from the shared shadcn components in
    `widgets/_shared/ui/`. That folder holds the factory's only
    `components.json`, and the only copy of each component.
  - Colours, radius, spacing and fonts are the tokens of one theme,
    `widgets/_shared/theme.css`. Inside Grist, the SDK sets Grist's own
    colours, radius and font over them (ADR 0008). Changing that file, or
    the shadcn style it is built from, restyles every widget in the next
    release.
  - A widget never hard-codes a colour or a size in pixels, and lint
    enforces it.
  - Third-party views (the Gantt's timeline, the map, the board's drag and
    drop) take their colours from the same tokens.
- **English and French from the first wave.**
  - A small translation helper in `widgets/_shared/` gives each widget
    an `en` and a `fr` dictionary. The language comes from Grist where the
    widget API exposes it, otherwise from the browser.
  - CI fails on a key missing from either language.
- **The lowest access level that works.** `read table` by default; `full`
  only for a widget that writes, and justified in its `SPEC.md`. Grist
  keeps only the first `ready()` call, so this is chosen at design time.
- **Modes, not near-duplicates.** One widget has modes (Gantt and
  timeline; map and choropleth; viewer and gallery) when the modes share
  their mapped columns and most of their code; otherwise they are two
  widgets.
- **API keys never go in widget options**, which every editor of the
  document can read.
  - Each person keeps their own key in their own browser.
  - The widget says plainly which data goes to which provider.
  - There is no proxy: it would need a server and a secret.
- **Libraries under an allowed licence:** MIT, BSD, Apache-2.0 or ISC, and
  CI checks it. No GPL or dual-licensed libraries, which rules out several
  well-known Gantt libraries.
- **Columns declared in the manifest.** The catalog's `grist-widgets.json`
  publishes each widget's columns, from its `SPEC.md`. In a self-hosted
  Grist that reads this list, an AI can then add a widget and map its
  columns through Grist's MCP server, which gained widget settings in
  August 2026.

## Wave 1: the core, 10 widgets

These answer the strongest demand, and together they use every part of
the widget API at least twice: the selected row, all rows, writes, mapped
columns, options, attachments, and linking. They are also the factory's
reference code. A new widget starts from the core widget closest to it,
and the skills point agents at them.

**The pilot (F1) is the Kanban board.** It is in high demand and of medium
size. It uses writes, mapped columns, options and linking, and the
`task-board` example is its starting point.

| # | Widget | Job | Access | Modes | Starts from | Demand |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Kanban board ([built](../widgets/kanban-board/SPEC.md)) | Move cards between status columns by dragging; card fields and order chosen in options | full | — | `examples/task-board` | Strong: 1,742 views; asked for since 2023; in every comparable tool |
| 2 | Record editor ([built](../widgets/record-editor/SPEC.md)) | Edit a record inside Grist: typed fields (Choice, Ref, Date), validation, conditional fields, Save and Cancel | full | multi-step wizard | `examples/form-edit` | Strong: in the forum's "top 5 requests"; Grist Forms are public-only |
| 3 | Record selector ([built](../widgets/record-selector/SPEC.md)) | Find a row by search and drive the other widgets on the page | read table | — | — | Medium; the piece that makes dashboards work |
| 4 | Gantt chart ([built](../widgets/gantt/SPEC.md)) | Plan tasks with dependencies and milestones; move and resize bars | full | timeline, resources | gantt-widget | Strong: 2,549 and 3,734 views |
| 5 | Map ([built](../widgets/map/SPEC.md)) | Points by coordinates or address, colour by category, clusters, linked selection | read table (full to geocode) | choropleth | world-map | Medium; standard everywhere |
| 6 | Chart builder ([built](../widgets/chart-builder/SPEC.md)) | Charts beyond Grist's own: combined, heat map, radar, colour scales | read table | — | — | Medium: 897 views on colour scales |
| 7 | Grouped / Pivot view ([built](../widgets/grouped-view/SPEC.md)) | Group by a value with collapsible groups; aggregate in a pivot | read table | grouped, pivot | — | Medium: 673 views; the official pivot is unmaintained since 2024 |
| 8 | Attachment viewer & gallery ([built](../widgets/attachment-viewer/SPEC.md)) | Show the selected row's images and PDFs large; all of a table's attachments in a grid | full (see note) | viewer, gallery | `examples/attachment-gallery` | Strong: 710 views; many hand-written viewers |
| 9 | File uploader ([built](../widgets/file-uploader/SPEC.md)) | Drop files into an attachments column, with type and size limits | full | — | — | Medium: forms take no attachments |
| 10 | Document template ([built](../widgets/document-template/SPEC.md)) | One document per row (quote, certificate, letter) from an editable HTML or Liquid template; print to PDF, optionally attach it | full (see note) | list report | — | Strong: 1,082 views; 17,347 at Retool; Airtable's Page designer |

Notes for their specs:
- **Kanban:** a card's text is data the widget does not control, so it is
  rendered as text, never as HTML.
- **Record editor:** version 0.1 has the typed fields, number checks, Save,
  Cancel and New. Required and conditional fields, and the wizard mode, come
  in a later version (its `SPEC.md`).
- **Grouped / Pivot view:** read-only, so the total (sum, average,
  minimum, maximum) is chosen for the session, not saved; mapping an Across
  column turns the groups into a pivot table.
- **Gantt:** on kibo-ui's Gantt (shadcn registry `@kibo-ui`, MIT; dnd-kit,
  date-fns, jotai), the component the gantt-widget already used, kept at
  the maintainer's request and shared in `widgets/_shared/kibo-ui/`.
  Version 0.1 is the gantt-widget's behaviour; dependencies, milestones
  and the resources mode come later.
- **Map:** on mapcn's map (shadcn registry, MIT; MapLibre GL, BSD-3), the
  component the world-map already used, kept at the maintainer's request
  and shared in `widgets/_shared/ui/map.tsx`. Version 0.1 has the points
  mode and the world-map's countries (choropleth) mode, coloured from the
  theme. The tiles are its only network calls. Their host is fixed in
  its CSP, and so is the geocoder's when geocoding is turned on.
- **Chart builder:** shadcn's charts (Recharts), confirmed by the
  maintainer, so charts take the theme like everything else; the component
  is shared in `widgets/_shared/ui/chart.tsx`. Version 0.1 has bars,
  stacked bars, lines, areas, bars and lines, pie and radar; the heat map
  and colour scales come later.
- **Attachment viewer:** attachments are read with Grist's temporary
  access token, which Grist gives only to a widget with full access, so the
  viewer asks for `full` (it writes nothing). Whether `read table` can be
  enough is in "Still to find out". The self-hosted case, where the download URL can be wrong,
  is in its e2e test.
- **Document template:** the user's template is rendered in a sandbox
  with no scripts. Version 0.1 has its own small template language
  (`{{Column}}` and a `{{#rows}}` section) rather than Liquid, and no
  attaching yet. It asks for `full` to read the columns' types; it writes
  nothing to the document.

## Wave 2: widely asked for, low cost

| # | Widget | Job | Access | Starts from | Demand |
| --- | --- | --- | --- | --- | --- |
| 11 | Signature pad ([built](../widgets/signature-pad/SPEC.md)) | Sign on a tablet; the image is stored as an attachment | full | — | Medium: a forum thread; in Glide and Retool |
| 12 | Duplicate finder ([built](../widgets/duplicate-finder/SPEC.md)) | Find duplicates, approximate ones included, and merge them; a data-quality report per column (blanks, mixed types, broken references) | full | — | Strong: 3,361 views |
| 13 | Schema viewer ([built](../widgets/schema-viewer/SPEC.md)) | An entity-relationship diagram of the document's tables and references | full (metadata tables) | `examples/schema-preview` | Medium: 908 views; useful to people and to AI |
| 14 | Mermaid diagram ([built](../widgets/mermaid-diagram/SPEC.md)) | Render a Mermaid diagram written in a cell or generated from rows | read table | — | Medium: 1,224 views; easy for an AI to write |
| 15 | Bulk editor ([built](../widgets/bulk-editor/SPEC.md)) | Apply a value or a status to the filtered rows, with a confirmation and undo | full | `examples/mark-done`, `examples/bulk-mark-done` | Low; the two examples' job |
| 16 | Mail merge ([built](../widgets/mail-merge/SPEC.md)) | Personal e-mails for the filtered rows, as drafts or `mailto:` links: no provider, no key | read table (full to log) | create-email-draft | Medium: shown at a community webinar |

Notes:
- **Duplicate finder:** a merge deletes rows, so it shows a preview first
  and stays one action in Grist's undo.
- **Mermaid:** the SVG is rendered in Mermaid's strict security mode.
- **Mail merge:** built with `full` access, not `read table`: it logs the
  e-mails opened, and reads the columns its placeholders name from the
  table.

## Wave 3: the widgets that depend on a key or an outside service

| # | Widget | Job | Access | Starts from | Notes |
| --- | --- | --- | --- | --- | --- |
| 17 | REST enrichment | Call an API for the row and write the answer into mapped columns (SIRENE, BAN, exchange rates) | full | `examples/rest-fetch` | The allowed domains are listed in its options and in its CSP; the key follows the rule above |
| 18 | Ask AI | Ask questions in plain language about a filtered view | read table | ask-ai-widget | It must do what Grist's own assistant and MCP server don't; the key leaves the widget's options |
| 19 | Scan with AI | Extract fields from a PDF or an image into mapped columns | full | scan-with-ai | Nothing like it in Grist; the files go to a provider, and the widget says so |

## Later, when the factory keeps pace

Possible additions, in no fixed order:
- DOCX template;
- Tree view and Org chart, as one widget with two modes;
- KPI cards;
- Barcode generator;
- Address geocoder;
- iCal export;
- AI column fill;
- Barcode scanner.

The Barcode scanner is not a priority. It also depends on the camera being
allowed in a widget's iframe, which is unknown (grist-core #2550).

## Not in the catalog

- **Already in Grist or its official gallery,** so not rebuilt: Calendar,
  Action button, Markdown, Notepad, Invoices, Print labels, QR code, video
  player, Dropbox, JupyterLite, Flashcards and the inspector widgets.
  Invoices and Print labels are covered by the Document template.
- **news-feed-widget** leaves the list: its demand is low and it depends
  on a third-party service. Its current install URL keeps working.

The examples that only show the API become **test fixtures** (against a
real Grist) and **checked docs snippets**, not catalog widgets. The API
coverage check (plan, F3) makes sure every public name still has an
example:

| Example | Becomes |
| --- | --- |
| hello-world | the scaffold's starting point |
| declared-columns, reads-demo, writes-demo, typed-reads, widget-options, theme-demo | test fixtures and docs snippets |
| schema-migration | a test fixture: it changes the document's structure with full access, too risky for the catalog |
| spreadsheet-grid | dropped: it duplicates Grist's own table |

## Still to find out

- Whether the widget API exposes Grist's interface language, or only the
  browser's language is available.
- How widgets behave in Grist Desktop: a 2026 forum thread reports them
  not working in 0.3.13.
- Whether a widget with `read table` access can get an access token to
  download attachments (the Attachment viewer asks for `full` until then).
- The licence of each library a widget bundles, checked when its spec is
  written.
- Install counts for any widget, here or at competitors: none were found.
