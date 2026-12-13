# 0033. A Dependabot pull request behind `main` is replaced

- **Status:** superseded by [0034](../../decisions/0034-the-solo-factory.md) (2026-12-13); before that, accepted on its merge, on the maintainer's brief of
  2026-12-12 (they chose, in the session, to have the agent close
  Dependabot's pull requests behind `main` and open its own with the same
  versions, and to describe that in `catalog-upgrade`)
- **Date:** 2026-12-12
- **Amends:** [ADR 0004](./0004-release-train.md)'s "no commit onto
  Dependabot's branches", which still holds

## Context

`main`'s ruleset requires a branch up to date with it. After each merge,
every open Dependabot pull request falls behind. Dependabot rebases only
when its own run comes round, or on an `@dependabot` command; an agent's
command is neutralised on GitHub, and no commit may land on Dependabot's
branch (ADR 0004). So a Dependabot pull request behind `main`, or in
conflict with it, can wait a week or more, and a conflicted one never
merges.

## Decision

1. **The agent replaces it.** It opens its own pull request with the
   same versions, on a branch from `main`: an action's pin is the commit
   its tag names (the `^{}` line of `git ls-remote` for an annotated tag);
   a package's lockfile is made again with `pnpm`, under the age check
   ([ADR 0006](../../decisions/0006-dependency-age.md)), never an exclude entry: a
   version still too young waits for a later run, and Dependabot's pull
   request stays open until then. A
   change that ships (the template's included) gets its changeset, since
   the changeset check lets only Dependabot's own pull requests through.
2. **Then it closes Dependabot's,** with a link to the replacement, once
   that is open. Dependabot doesn't reopen that version; its next
   version arrives as a new pull request.
3. **The replacement is any other pull request:** reviewed and merged
   under [ADR 0031](./0031-publication.md)'s rules, its warnings
   included.

## Consequences

- An update no longer waits on Dependabot's schedule once `main` has
  moved.
- The replacement's commits are the agent's: the routine changeset the
  release train writes counts only Dependabot's, so it doesn't count
  them twice.
- A Dependabot pull request still up to date with `main` and green is
  merged as it is.
