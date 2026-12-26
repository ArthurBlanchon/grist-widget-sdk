# Decisions

One decision per file: its context, the decision and its consequences. A
decision in force is rewritten in place when it changes, and git keeps its
history ([ADR 0034](./0034-the-solo-factory.md)). A record whose decision
no longer holds has its status set to "superseded by NNNN"; the
superseded records of the process and of the releases are in
[`docs/history/decisions/`](../history/decisions/).

To add one, copy the shape of the latest file, take the next number, and
link it from where the decision is applied.

| # | Decision |
| --- | --- |
| [0001](./0001-two-site-origins.md) | Two independent origins for the site (amended by 0031: both serve the `site` branch) |
| [0002](./0002-real-grist-only.md) | Widgets render only in a real Grist |
| [0003](./0003-widgets-use-the-sdk.md) | Widgets read Grist only through the SDK, from one package |
| [0004](../history/decisions/0004-release-train.md) | One version, one weekly train, published from main only (amended by 0029: no weekly cadence) (superseded by 0034) |
| [0005](./0005-one-declaration.md) | One declaration, and a provider always |
| [0006](./0006-dependency-age.md) | A minimum age for every dependency |
| [0007](./0007-widget-factory.md) | This repository is a widget factory |
| [0008](./0008-shared-design-system.md) | One design system for every catalog widget |
| [0009](../history/decisions/0009-install-urls.md) | Install URLs on gristwidgets.com (superseded by 0038) |
| [0010](./0010-api-keys.md) | API keys never go in widget options |
| [0011](./0011-reference-widgets-retired.md) | The six reference widgets are retired, not released again (amended by 0026: deletion set aside for now) (superseded by 0035) |
| [0012](../history/decisions/0012-merge-authority.md) | Who merges what (amended by 0029: every release is the maintainer's; by #205: a go names the head and lapses on a push; by 0030: the releases and the process are theirs, the rest the agents'; by 0031: warnings, and their approval of each publication) (superseded by 0034) |
| [0013](../history/decisions/0013-widget-channels.md) | A catalog widget's channels: one per major, and dev (superseded by 0038) |
| [0014](../history/decisions/0014-catalog-lists.md) | The catalog's lists, and an id per major in Grist's (superseded by 0038) |
| [0015](./0015-widget-licences.md) | The licences a catalog widget may ship |
| [0016](./0016-widget-csp.md) | A Content Security Policy in every catalog widget's page |
| [0017](./0017-widget-options-version.md) | Widget options carry the version that wrote them (amended by 0030) |
| [0018](./0018-standard-criteria.md) | Every catalog widget meets four standard criteria |
| [0019](./0019-report-a-problem.md) | "Report a problem" is a link the person opens, never telemetry |
| [0020](../history/decisions/0020-agents-on-issues.md) | What agents do to issues on their own (superseded by 0034) |
| [0021](./0021-chrome-language.md) | The SDK's chrome speaks the languages the widget declares |
| [0022](./0022-declared-references-read-ids.md) | A declared reference column reads as row ids (superseded by 0036) |
| [0023](./0023-template-is-the-only-start.md) | The template is the only starting point; examples/ is retired (amended: the shared components are served as a shadcn registry item) |
| [0024](../history/decisions/0024-release-0.8-before-m5-m7.md) | 0.8.0 ships once the refactoring is done; M5 and M7 follow it (superseded by 0034) |
| [0025](../history/decisions/0025-widget-hosting-growth.md) | Hosting that holds at 100 widgets: each major's newest version only (superseded by 0038) |
| [0026](../history/decisions/0026-one-maintenance-model.md) | One way to maintain a widget, in the catalog or in its own repository (amended 2026-12-12: no scheduled "Unreleased widget changes" pull request) (superseded by 0034) |
| [0027](../history/decisions/0027-widget-release-train.md) | Catalog widgets ship by an approved train; `main` is `/dev/` (amended by 0029 and 0030; its train not built, by 0031) (superseded by 0034) |
| [0028](../history/decisions/0028-continuous-delivery.md) | Continuous delivery: approval by design, not by go (amended by 0029, 0030 and 0031) (superseded by 0034) |
| [0029](../history/decisions/0029-releases-on-demand.md) | Releases on the maintainer's decision; models through their subscription only (amended by 0030 and 0031) (superseded by 0034) |
| [0030](../history/decisions/0030-process-and-releases.md) | The maintainer approves the releases and the repository's process; agents merge the rest (amended: a run's line in the upkeep log is delivery; by 0031: warnings, and the maintainer's approval of each publication; by #226: work starts from the maintainer's brief, the process is settled) (superseded by 0034) |
| [0031](../history/decisions/0031-publication.md) | Nothing reaches the people using the site without a publication; `main` is dev (in force since 2026-12-12) (superseded by 0034) |
| [0032](./0032-tests-keep-bar.md) | Proof first; a test is kept only past the keep bar (T3 Code's testing rules) |
| [0033](../history/decisions/0033-dependabot-replaced.md) | A Dependabot pull request behind `main` is replaced by the agent's own (superseded by 0034) |
| [0034](./0034-the-solo-factory.md) | The solo factory: control at the release, speed everywhere else (supersedes the process records 0004, 0012, 0020, 0024, 0026 to 0031, 0033) (amended 2026-12-13: fast checks on pull requests, everything on `main`; the work left is issues) |
| [0035](./0035-template-only-external-widget.md) | The template is the only external widget the factory checks (supersedes 0011) |
| [0036](./0036-one-cell.md) | One closed type for a cell |
| [0037](./0037-one-write-door.md) | One door for every write of a record |
| [0038](./0038-one-number-one-address.md) | One number for everything, one address per widget (supersedes 0009, 0013, 0014 and 0025) |

## The rules in force

A record says why; its status line keeps what changed it since. The rules
as they stand, without following those amendments, are in these pages,
kept current with each record:

| Topic | Where |
| --- | --- |
| The objective, a batch, who merges what, a release | [`AGENTS.md`](../../AGENTS.md) |
| What blocks an install, what holds `main` | [`guardrails.md`](../operations/guardrails.md) |
| The independent and release reviews | [`independent-review.md`](../operations/independent-review.md) |
| A release: its number, its steps, npm | [`releasing.md`](../operations/releasing.md) |
| The site: its origins, its publication, dev | [`site-deploy.md`](../operations/site-deploy.md) |
| What the maintainer set up outside the files | [`maintainer-setup.md`](../operations/maintainer-setup.md) |
| The catalog widgets | [`widgets/AGENTS.md`](../../widgets/AGENTS.md) |
| Upkeep, on the maintainer's brief | [`upkeep.md`](../operations/upkeep.md) |

The plans in [`docs/history/`](../history/) hold the reasoning in full. The design
rules of the SDK are in [architecture](../architecture.md#design-rules).
The SDK's former "open questions" page is kept as
[`docs/history/2026-11-14-sdk-open-questions.md`](../history/2026-11-14-sdk-open-questions.md):
most of it was settled by 0.5–0.7.
