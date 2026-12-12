# Upkeep log

> One line per scheduled run ([upkeep](./upkeep.md)), latest first: the
> date, the skill, and what it did, or that there was nothing to do. A
> rhythm with no recent line is a missed run.

- 2026-12-12: `release-widgets`, the first publication (ADR 0031, on the
  maintainer's go to prepare it): the site 0.0.11 and fifteen widgets as
  patches, carried from "Unreleased widget changes" (#162), in #223. Its
  release review found nothing blocking; the maintainer approved
  `publication`, and `Publish` pushed `widgets-dist` and `site`. Every
  widget is a library update, nothing changed on screen: in CI, the light
  theme `unchanged` for all, the dark resize of `TODO.md` on
  attachment-viewer and the Gantt's noise. The hosts then moved to `site`
  (Cloudflare `root`, Pages `/docs`). Each version is served on both
  origins, on `/v0/` and `/latest/`, and in `catalog.json`; the headers
  match `_headers`; each production `/dev/` points to
  `dev.gristwidgets.com`.
- 2026-12-01: `sota-review`, the Kanban board alone (by hand, on the
  maintainer's request for a production-grade Kanban): five issues opened,
  #165 to #169. They cover the columns from the Choice's choices, drag and
  drop by touch and keyboard with an order in a column, richer cards with
  a side panel and create and delete, search and filters, and one Tab stop
  per column with virtualized columns, collapse, WIP limits and swimlanes.
  Compared with Airtable, Baserow, the Grist community's kanbans (Ultra
  Kanban, marine-vll/widget-test) and the drag-and-drop libraries:
  Pragmatic drag and drop 4.0, dnd-kit (stable line unchanged since
  2024-12), @tanstack/react-virtual.
- 2026-11-28: `release-widgets` (by hand, on the maintainer's go, outside
  the monthly run): the SDK fix for a ChoiceList's first choice "E" (#135)
  had stayed out of the catalog, #136 having merged after #137's release.
  All 16 widgets' builds differed from their releases; all 16 released as
  patches in #145 (record-editor 0.2.4 the fix, schema-viewer 0.2.2 without
  the linking alert, the others rebuilt). CI: 15 unchanged on screen, the
  Gantt at its 0.17 % floor. Each version served on both origins, on `/v0/`
  and `/latest/`, and in `catalog.json`. How it went unseen: ADR 0026,
  proposed (#146).
- 2026-11-16: `sota-review`, visualisation (run by hand, before the
  scheduled tasks exist): five issues opened, #91 to #95. #92 (mermaid
  limits), #93 (grouped-view counts) and #94 (kanban keyboard) are released;
  #91 (demo pages) waits for the go on #99; #95 (mermaid text alternative)
  is `proposed`.
- 2026-11-16: the schedule set; no run yet.
