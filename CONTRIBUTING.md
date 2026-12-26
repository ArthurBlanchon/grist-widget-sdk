# Contributing

Development here is done with AI agents. Start with [`AGENTS.md`](./AGENTS.md):
it is the entry point, for agents and people alike, and points to the
architecture, the decisions, the procedures and the skills. Cursor and the
other agents that support `AGENTS.md` read it natively.

## Workflow

- Plan in conversation with the maintainer.
- Track the work left in [GitHub issues](https://github.com/ArthurBlanchon/grist-widget-sdk/issues):
  a pull request that finishes one says `Closes #n`. Finished plans and
  superseded records are in [`docs/history/`](./docs/history/).
- Record a lasting choice in [`docs/decisions/`](./docs/decisions/).
- Ship history through `pnpm changeset`, which generates the packages' and the
  widgets' `CHANGELOG.md` files on release.

## CI

`.github/workflows/ci.yml` runs the checks of a pull request into `main`,
and of `main` itself:
- its `changes` job picks the jobs a diff needs (`scripts/ci/changes.mjs`,
  one rule per job): a pull request runs the fast checks, a push to `main`
  runs every job, the widgets in a real Grist included
  ([testing.md](./docs/operations/testing.md));
- its `gate` job passes when those passed, and `supply-chain` (nothing
  in the change weakens what protects an install). It is the check
  `main`'s ruleset requires
  ([maintainer-setup.md](./docs/operations/maintainer-setup.md)).

A docs-only pull request runs almost nothing and still merges without a
bypass. A new check is three changes: a job in `ci.yml`, a rule in
`changes.mjs` (or `MAIN_ONLY` for a slow one), and an entry in `gate`'s
`needs`.

## Language

English for docs, comments, commits and pull request text, unless a file
explicitly requires otherwise.

## Conduct and security

Everyone taking part follows the [code of conduct](./CODE_OF_CONDUCT.md).
Report a vulnerability privately, as [SECURITY.md](./SECURITY.md) explains,
never in a public issue.
