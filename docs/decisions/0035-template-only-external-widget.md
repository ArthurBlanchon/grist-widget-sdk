# 0035. The template is the only external widget

- **Status:** accepted
- **Date:** 2026-12-13
- **Supersedes:** [ADR 0011](./0011-reference-widgets-retired.md)

## Context

Six reference widgets live in repositories of their own: gantt-widget,
news-feed-widget, ask-ai-widget, world-map, create-email-draft and
scan-with-ai. CI checked every SDK and CLI pull request against their
`dev` (the real-widgets job), and a skill moved them onto each release.
They get no release ([ADR 0011](./0011-reference-widgets-retired.md)),
the catalog rebuilds their jobs, and moving them onto 0.9.0 was paused.
Keeping them green costs a job on each pull request and a batch after
each release, for widgets nobody installs again.

## Decision

The factory drops the six from its process. The template, scaffolded
from the published CLI and deployed by `template-canary.yml`, is the only
external widget it checks. The six repositories are left as they are.

## Consequences

- `ci.yml` loses its `real-widgets` job; `real-widgets.yml`, its scripts
  and the `upgrade-reference-widgets` skill go.
- The real-Grist harness the catalog uses (`pnpm e2e:grist`,
  `write-round-trip.mjs`, `ref-read.mjs`) moves to `scripts/real-grist/`.
- An SDK change is proved by the catalog widgets in a real Grist, the
  external install and scaffold smokes, and the template canary
  ([testing](../operations/testing.md#real-grist)).
- No job builds widget code written for an older template or SDK against
  the new packages: a break there shows only in a user's widget. The
  by-hand check in `packages/create-grist-widget/AGENTS.md` covers it
  before a release that touches `upgrade` or the template.
- Bringing the remaining widgets into the catalog (M7) is catalog work,
  unchanged.
