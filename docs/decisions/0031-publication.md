# 0031. Nothing reaches the people using the site without a publication; `main` is dev

- **Status:** proposed; accepted on its merge, on the maintainer's go. It
  applies step by step, as each part of "Implementation" merges. Until a
  part has merged, the records it amends hold as written.
- **Date:** 2026-12-11
- **Amends:**
  - [ADR 0001](./0001-two-site-origins.md): the two origins stay, each
    served from the same published branch, `site`, and only by a
    publication;
  - [ADR 0012](./0012-merge-authority.md) and
    [ADR 0030](./0030-process-and-releases.md): what needs the
    maintainer's go shrinks to the publications and a short list
    (decision 4); what the `guardrails` check reports becomes a warning;
  - [ADR 0013](./0013-widget-channels.md): a catalog widget's `/dev/`
    channel leaves the production origins for the dev origin;
  - [ADR 0027](./0027-widget-release-train.md): its train is not built.
    Its goals are met otherwise (releases on the maintainer's decision,
    ADR 0029; built from the tree their review read, #208); its decision
    8, the hook refusing deployment approvals, stays to do;
  - [ADR 0028](./0028-continuous-delivery.md): decision 9's isolation is
    the dev origin (decision 2 below); its step 2's approvals by pull
    request give way to warnings;
  - [ADR 0029](./0029-releases-on-demand.md): the site joins the releases,
    in the same publication as the catalog widgets.

## Context

The maintainer, on 2026-12-11: "ajouter une logique de publication du site
pour ne plus rien avoir qui touche les utilisateurs sans une étape de
publication que je contrôle et laisser tout le reste beaucoup plus libre
avec éventuellement une logique de warning". Then: one branch for both
hosts, "un deploy par défaut sur /dev pour tout, le site et les widgets de
dev et un path de publication qui supprime /dev et gère les versions des
widgets", and the same mechanism on another host for whoever clones the
repository.

What reaches people today:

- **npm:** only through the Version Packages pull request and the `npm`
  environment the maintainer approves (ADR 0029).
- **A catalog widget's version:** only through a pull request that raises
  it, the maintainer's go, and the `widgets-dist` environment they approve
  (ADR 0029, ADR 0030), built from the tree its review read (#208).
- **The site, at both origins, on every merge into `main`:** its pages,
  its code, and each widget's `/dev/`, which serves `main`'s code on the
  released widgets' origin. That shared origin is why a widget's policy,
  what its build may emit, and part of the `guardrails` check stay the
  maintainer's (ADR 0030, decision 1; ADR 0016).

So the rules guard `main`, file by file, because `main` reaches people.
Once nothing reaches people but a publication, `main` can be free, and the
maintainer's control sits at the publications.

## Decision

**Two publications reach people, each on the maintainer's approval: npm,
and the site with the catalog widgets. Everything merged into `main` is
dev, on an origin of its own. Agents merge the rest; what the `guardrails`
check finds becomes a warning the next publication's review reads.**

1. **The site is published, not deployed.** One publication releases the
   catalog widget versions it raises and the site, at both origins:
   - **The publication pull request.** An agent prepares it: it raises the
     site's version (`apps/www/package.json`, private) and the versions of
     the widgets to release, with their changelogs, and its body sums up
     everything since the last publication, warnings first (decision 3).
     It gets the release review (`independent-review.md`) and the
     maintainer's go, which names its head.
   - **The build.** After its merge, GitHub Actions builds, with no secret
     and from the tree the review read (#208's check): the new widget
     versions, then the site for each target (decision 5), from
     `widgets-dist` and those versions. Production has no `/dev/`: a
     widget's `/dev/` there is a one-line page saying where dev is.
   - **One approval.** One job, in an environment whose only reviewer is
     the maintainer and which only `main` may use, holds the deploy key.
     Once approved, it pushes the new versions to `widgets-dist`, then the
     built site to the branch `site`. Nothing else may push those two
     branches (decision 6).
   - **The hosts serve `site` as it is,** with no build of their own:
     GitHub Pages its `docs/` folder (github.io's build, under
     `/grist-widget-sdk/`), Cloudflare Pages its `root/` folder
     (`gristwidgets.com`'s, at the domain root). One branch, one push, one
     key; two builds, since Next writes its base path into its links and
     scripts (ADR 0001).
   - Between two publications nothing changes for the people using the
     site: no page, no widget, no site code. A docs fix waits for the next
     publication.
   - npm stays apart: the Version Packages pull request and the `npm`
     environment (ADR 0029, decision 2).
2. **`main` is dev, on its own origin.** Each push to `main` deploys, with
   no approval, the whole site as `main` builds it, each widget built from
   its source, to `dev.gristwidgets.com`: a second Cloudflare Pages project
   building `main` (ADR 0028's step 4 setup), whose previews also serve
   pull request branches. Never a path of a production origin: a path
   shares its origin, so `main`'s code could read what the released
   widgets keep in the browser (ADR 0010). github.io has no dev: a path
   under `arthurblanchon.github.io` would share the origin of every Pages
   site of the account. Dev is for trying, on throwaway data, never
   installed in a document with real data.
3. **Warnings, not blocks.** The `guardrails` check keeps finding what it
   finds today (a workflow, a script, a build configuration, a
   dependency's major or a new one, a widget's policy, a lockfile...), and
   reports it as a warning, with a neutral conclusion: it no longer fails
   a pull request, apart from decision 4. A pull request with a warning
   gets an independent review before an agent merges it, as a pull
   request needing the go does today, without the go. Each warning,
   with its pull request and review, goes into the next publication's
   summary, which the release review reads (ADR 0030, decision 3, already
   asks it to read `.github/` and `scripts/` since the last release).
   `gate` still blocks a red pull request; the `tests` check still refuses
   a test skipped, deleted or weakened.
4. **What stays the maintainer's go,** because it acts before any
   publication and outside the site:
   - a publication pull request, and the Version Packages pull request;
   - what agents are told: `AGENTS.md` files, `.claude/`, and the
     decision records;
   - what runs on the maintainer's or the agents' machines at install or
     commit: `pnpm-workspace.yaml` outside a catalog range
     (`minimumReleaseAge`, `allowBuilds`, `overrides`,
     `minimumReleaseAgeExclude`), `.npmrc`, a manifest's lifecycle scripts
     (the root's `prepare` sets `.githooks`), and `.githooks/`;
   - who is who: `.github/guardrails.json` and `.github/CODEOWNERS`;
   - what enforces this list and keeps `main` green: the workflow that
     reports the `guardrails` and `tests` checks
     (`.github/workflows/guardrails.yml`), `scripts/guardrails/` (the
     classifier, the tests check, the rulesets script and their tests),
     and `ci.yml`'s `gate` job and the jobs it requires. Several items
     above are found by their content, not their path (a raised version,
     a lifecycle script, a workspace setting), so a mistake in the
     classifier merged as a warning would lift the go on them;
   - a security fix, an advisory, `SECURITY.md` (disclosure is the
     maintainer's).

   The check fails on these, as today, and `.github/CODEOWNERS` keeps
   exactly these paths, which `codeowners.test.mjs` holds equal to the
   classifier (ADR 0030, decision 4).
5. **Portable to another host.** Whoever clones the repository can publish
   the same way elsewhere:
   - a publication's output is static files in a git branch, which any
     host serves (Netlify, Vercel, GitLab Pages, a server that pulls, a
     bucket that syncs); the approval and the push need only GitHub;
   - the targets are a list (folder, `SITE_BASE`, public URL), not two
     hosts written in the code: the folders are named by their base, not
     by their host;
   - the production URL and the dev URL are repository variables, read
     wherever the code names `gristwidgets.com` today for the site
     (`scripts/widgets/catalog.mjs`, `labels.mjs`, `build-site.mjs`); the
     SDK's and the CLI's links to the docs stay as they are;
   - the response headers are written as `_headers`, which Cloudflare and
     Netlify read; another host translates them (`site-deploy.md` says
     how). A widget's policy doesn't depend on them: it is in its
     `index.html` (ADR 0016);
   - dev is whatever the host previews a branch with, or a workflow
     pushing `main` to it: the one rule is an origin of its own.
6. **The gate is in the settings, not in the files.** Agents can change
   any workflow, so a publication holds only if no workflow can push
   `widgets-dist` or `site` without the approved environment's key:
   - rulesets let only the deploy key update `widgets-dist` and `site`,
     with no bypass;
   - only the publication environment holds that key, for `main`, the
     maintainer its only reviewer;
   - GitHub Pages serves `site`, and the production Cloudflare project
     builds nothing and serves `site`;
   - npm's trusted publishing names the `npm` environment.

   The maintainer sets them (decided 2026-12-11: the work goes ahead as if
   they were in place, and they are added when the publication workflow
   is ready). Decision 3 waits for them: until the rulesets and the
   publication environment are in place, a workflow change could push
   `widgets-dist` and release a version for good (ADR 0029), so
   `.github/` and `scripts/` stay the maintainer's go until then
   (Consequences).

## Alternatives

- **ADR 0027's train, as written:** widgets in changesets, a release
  workflow of its own, the `widgets` environment and a deploy hook. Its
  goals are met by ADR 0029, ADR 0030 and #208 at a fraction of the
  machinery, and it would leave the site deploying from `main`.
- **Keep guarding `main` file by file** (ADR 0030 as it is): every change
  to a workflow, a script or a build configuration waits for the
  maintainer, though none reaches anyone before a publication.
- **Dev at `/dev/` under the production origin:** what the maintainer
  first asked. It keeps `main`'s code on the released widgets' origin,
  the risk decision 2 exists to remove.
- **A branch per host:** two pushes and two keys for the same content; one
  branch with a folder per base does it with one.
- **Deploying the site from Actions with each host's API token** (Wrangler
  for Cloudflare): a token per host in the environment, and a step per
  host. A branch is served by any host, with nothing to store but the
  deploy key.
- **The site deploying on every merge, the widgets alone published:**
  today's design. The site's code runs where the released widgets are
  served, and its pages change without the maintainer.

## Consequences

- **Implementation, each part in its own pull request, on the
  maintainer's go, in this order:**
  1. this record;
  2. the publication: `build-site.mjs`'s targets and its production and
     dev builds, the publication workflow (build, then the one approved
     job pushing `widgets-dist` and `site`), the site's version, the
     one-line `/dev/` pages, `deploy-apps.yml` reduced to what dev needs,
     `site-deploy.md` and `releasing.md`, and the release review's prompt
     (`independent-review.md`): the site's range since the last
     publication (`apps/www/`, its dependencies, what the production build
     places), and, once part 3 is in, the summary of warnings;
  3. the warnings, once decision 6's rulesets and publication environment
     are in place: the `guardrails` check's neutral conclusion apart from
     decision 4, the publication summary (every warning since the last
     publication), `.github/CODEOWNERS` cut to decision 4's paths with
     `codeowners.test.mjs`, `guardrails.md`;
  4. `AGENTS.md`'s "Who merges what", `widgets/AGENTS.md`, the skills
     (`release-widgets` prepares the publication pull request), the
     hook refusing deployment approvals (ADR 0027, decision 8), the
     amended records' statuses and this folder's README, and `TODO.md`;
  5. portability: the URLs as repository variables, the headers
     translated in `site-deploy.md`.
- **The maintainer's setup** (decision 6), when part 2 is ready: the
  publication environment and its deploy key, the rulesets on
  `widgets-dist` and `site`, GitHub Pages from `site`'s `docs/`, the
  production Cloudflare project serving `site`'s `root/` with no build,
  and a second Cloudflare project building `main` for
  `dev.gristwidgets.com`.
- **Accepted, until decision 6's settings are in place:** a workflow
  merged into `main` could push `site` or `widgets-dist` with
  `GITHUB_TOKEN`, so the publication is a rule agents keep, not a lock.
  For the site, that is no weaker than today, where it deploys with no
  approval at all. For `widgets-dist` it would be weaker, since a version
  is released for good: so a workflow or script change keeps needing the
  go until then (part 3 waits for the settings), as today.
- **Accepted for good:**
  - code merged into `main` runs in CI before any publication, with
    `main`'s `GITHUB_TOKEN` (read-only on pull requests, `contents:
    write` where a workflow asks for it): its review is the independent
    review of its pull request, then the publication's;
  - the approved job runs the publication workflow as `main` has it at
    the approved commit: the publication's review reads that workflow's
    changes since the last publication, warnings first;
  - dev runs code nobody has approved, on an origin no released widget
    shares: tried on throwaway data, never installed with real data, as
    `/dev/` is today.
- **Fewer rules for the catalog.** Once dev has left the production
  origin, a widget's policy and what its build emits matter only at its
  release, which reads them: ADR 0030's guard of `csp:`, and the parts of
  ADR 0028's and ADR 0030's records written for `/dev/` on the released
  origin, can become warnings (in part 3).
- **A publication's review grows,** since it covers everything since the
  last one; the summary of warnings is what keeps it short.
- **The `/dev/` URLs already in documents** stop serving code: the
  one-line page says where dev moved, with no redirect, so a document
  doesn't start running another origin's code unannounced.
