# 0031. Nothing reaches the people using the site without a publication; `main` is dev

- **Status:** accepted on its merge (#218), on the maintainer's go; in
  force since 2026-12-12. Parts 1 to 4 have merged (#218; #219; #220,
  #221 and #222; part 4 with the consolidation of the rules), the first
  publication shipped (#223), and decision 6's settings were in place the
  same day ([maintainer-setup.md](../operations/maintainer-setup.md)),
  but `main`'s ruleset, still to apply. Part 5 is left. Of the risks
  accepted until those settings, two stay: a mistake in the classifier,
  merged with a warning, would lift decision 4's block for later pull
  requests (`guardrails.md`, "What the checks can't stop"); and until
  `main`'s ruleset requires `guardrails-main`, `tests-main` and the code
  owner's review, decision 4's block is a rule agents keep, not a lock
- **Date:** 2026-12-11
- **Amends:**
  - [ADR 0001](./0001-two-site-origins.md): the two origins stay, each
    served from the same published branch, `site`, and only by a
    publication;
  - [ADR 0012](./0012-merge-authority.md) and
    [ADR 0030](./0030-process-and-releases.md): the maintainer's control
    becomes their approval of each publication; what the `guardrails`
    check reports becomes a warning, apart from a weakened install
    defence (decision 4);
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
repository. Then, on the blocks left: "go pour ta recommandation" (every
block a warning, written on the pull request and told in the conversation,
but a weakened install defence), and "on note qu'il faut terminer les
réglages mais on lève les bloquants asap".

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
dev, on an origin of its own. Agents merge everything else; what the
`guardrails` check finds becomes a warning, told to the maintainer and read
by the next publication's review. One thing still blocks: weakening what
protects an install.**

1. **The site is published, not deployed.** One publication releases the
   catalog widget versions it raises and the site, at both origins:
   - **The publication pull request.** An agent prepares it: it raises the
     site's version (`apps/www/package.json`, private) and the versions of
     the widgets to release, with their changelogs, and its body sums up
     everything since the last publication, warnings first (decision 3).
     It gets the release review (`independent-review.md`); once that is
     posted and its checks are green, an agent merges it. The
     maintainer's approval below is the publication: they give it after
     reading the review. Nothing else merges into `main` until the
     publication has run (`AGENTS.md`'s freeze); a refused publication is
     reverted.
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
   - npm stays apart, the same way: an agent merges the Version Packages
     pull request after its release review, and the `npm` environment's
     approval is the release (ADR 0029, decision 2).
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
3. **Warnings, not blocks.** The `guardrails` and `tests` checks keep
   finding what they find today (a workflow, a script, a build
   configuration, a dependency's major or a new one, a widget's policy, a
   lockfile, the agents' rules, a decision record, a test removed...), and
   report it as a warning, with a neutral conclusion: they no longer fail
   a pull request, apart from decision 4. For a pull request with a
   warning:
   - it gets an independent review before an agent merges it, as a pull
     request needing the go does today, without the go;
   - its author writes each warning on the pull request, and tells the
     maintainer in the conversation when it merges;
   - each warning, with its pull request and review, goes into the next
     publication's summary, which the release review reads (ADR 0030,
     decision 3, already asks it to read `.github/` and `scripts/` since
     the last release).

   `gate` still blocks a red pull request (the `main` ruleset requires
   it), and `AGENTS.md`'s rules hold: a test is never skipped, deleted or
   weakened to get green. A security fix is prepared in a private
   security advisory, never in a public pull request before its release
   (`SECURITY.md`).
4. **One block: a weakened install defence.** The `guardrails` check fails,
   and the maintainer's go lifts it, on a pull request that weakens what
   protects every install, the maintainer's machine, the agents' and CI's,
   before any publication:
   - `minimumReleaseAge` lowered or removed, an entry added to
     `minimumReleaseAgeExclude`, or a package added to `allowBuilds`, in
     `pnpm-workspace.yaml`;
   - a lockfile that resolves a package from anywhere but the registry,
     with an integrity that isn't the registry's, or younger than
     `minimumReleaseAge` (`scripts/guardrails/deps.mjs`), since a frozen
     install trusts the lockfile;
   - any change to an `.npmrc` (the registry, scripts, trust);
   - a lifecycle script added or changed in a manifest (`preinstall`,
     `install`, `postinstall`, `prepare`...: the root's `prepare` sets
     `.githooks`), or a change to `.githooks/`.

   A package that runs at install can't be unpublished from a machine,
   and getting an install green is the mistake an agent is most tempted
   by. Keeping or tightening these is free. `.github/CODEOWNERS` keeps
   only the paths always blocked (`.npmrc`, `.githooks/`), which
   `codeowners.test.mjs` holds equal to the classifier (ADR 0030, decision
   4).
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
   - npm's trusted publishing names the `npm` environment;
   - the maintainer's own tokens are out of every agent surface (`TODO.md`,
     section 0), so that only they can approve a deployment.

   The maintainer sets them, and they stay to finish (`TODO.md`, section
   0). On their decision of 2026-12-11, the blocks are lifted as soon as
   part 2 of "Implementation" merges, without waiting for them (Consequences).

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
  2. the blocks lifted, as soon as possible: the `guardrails` and `tests`
     checks' neutral conclusion apart from decision 4, the warning written
     on the pull request, `.github/CODEOWNERS` cut to decision 4's paths
     with `codeowners.test.mjs`, `AGENTS.md`'s "Who merges what" and
     `widgets/AGENTS.md`, `guardrails.md` and `independent-review.md`
     (who reviews a pull request with a warning), the skills that speak
     of the go, and the hook refusing deployment approvals (ADR 0027,
     decision 8), since the approvals are then the only gate;
  3. the publication: `build-site.mjs`'s targets and its production and
     dev builds, the publication workflow (build, then the one approved
     job pushing `widgets-dist` and `site`), the site's version, the
     one-line `/dev/` pages, `deploy-apps.yml` reduced to what dev needs,
     the publication summary (every warning since the last publication),
     `release-widgets` preparing the publication pull request,
     `site-deploy.md`, `releasing.md`, and the release review's prompt
     (`independent-review.md`): the site's range since the last
     publication (`apps/www/`, its dependencies, what the production build
     places) and the summary of warnings;
  4. the amended records' statuses, this folder's README, and `TODO.md`;
  5. portability: the URLs as repository variables, the headers
     translated in `site-deploy.md`.
- **The maintainer's setup** (decision 6), to finish, the sooner the
  better, and by part 3 at the latest for what it needs: the
  publication environment and its deploy key, the rulesets on
  `widgets-dist` and `site`, GitHub Pages from `site`'s `docs/`, the
  production Cloudflare project serving `site`'s `root/` with no build,
  a second Cloudflare project building `main` for
  `dev.gristwidgets.com`, and their own tokens out of every agent surface.
- **Accepted by the maintainer (2026-12-11), from part 2 until decision
  6's settings are in place:** the publication is a rule agents keep, not
  a lock:
  - a workflow an agent merged could push `widgets-dist` with
    `GITHUB_TOKEN` and release a version for good (ADR 0029), or push
    `site`; for the site that is no weaker than today, for `widgets-dist`
    it is weaker, since today such a workflow needs the go;
  - an agent session still holding the maintainer's token could approve
    a deployment: the hook (part 2) catches a mistake, not intent;
  - until part 3 moves dev, `/dev/` still serves `main` on the released
    widgets' origin, while a widget's policy and what its build emits
    have become warnings;
  - a mistake in the classifier, merged as a warning, would lift decision
    4's block for later pull requests. Each of these is an agent's
    mistake that the independent review and the next publication's
    review read, not a lock.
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
  origin, are warnings from part 2.
- **A publication's review grows,** since it covers everything since the
  last one; the summary of warnings is what keeps it short.
- **The `/dev/` URLs already in documents** stop serving code: the
  one-line page says where dev moved, with no redirect, so a document
  doesn't start running another origin's code unannounced.
