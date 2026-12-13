#!/usr/bin/env node
// node scripts/guardrails/rulesets.mjs main
// node scripts/guardrails/rulesets.mjs branches
//
// The rulesets ADR 0028 (decision 1) asks for, as the JSON GitHub's REST API
// takes. The maintainer applies them (administration is theirs alone):
// docs/operations/guardrails.md gives the commands. Node's built-ins only.

import { pathToFileURL } from "node:url"

/** GitHub Actions' App: `gate`, `guardrails` and `tests` come from it. */
export const ACTIONS_APP = 15368

/** The repository's admin role: the maintainer, never the agents' identity (write). */
export const ADMIN_ROLE = 5

/**
 * main: a pull request, the code owner's review where CODEOWNERS names one,
 * and `gate` from GitHub Actions (a commit status of the same name doesn't
 * count; it needs ci.yml's `supply-chain`), no deletion, no force push
 * (ADR 0034). The one bypass is the admin role's, in a pull request only:
 * the maintainer merging past a weakened install defence they accept. No
 * `review` check: models run only in sessions (ADR 0029).
 */
export function mainRuleset() {
  return {
    name: "Protect default(main) branch",
    target: "branch",
    enforcement: "active",
    conditions: { ref_name: { include: ["~DEFAULT_BRANCH"], exclude: [] } },
    bypass_actors: [{ actor_id: ADMIN_ROLE, actor_type: "RepositoryRole", bypass_mode: "pull_request" }],
    rules: [
      { type: "deletion" },
      { type: "non_fast_forward" },
      {
        type: "pull_request",
        parameters: {
          allowed_merge_methods: ["merge", "squash", "rebase"],
          // .github/CODEOWNERS gives the maintainer every path where a
          // change is a guardrail whatever the edit (what decides the
          // checks among them): their review is required there, for the
          // head as it is (a push dismisses it), whatever the checks say.
          // Everything else has no owner, so no review is required there
          // by this rule; ci.yml's `supply-chain` holds what weakens an
          // install outside these paths (docs/operations/guardrails.md).
          dismiss_stale_reviews_on_push: true,
          require_code_owner_review: true,
          // As the ruleset has it today.
          require_extra_approval_for_unattributed_changes: true,
          require_last_push_approval: false,
          required_approving_review_count: 0,
          required_review_thread_resolution: false,
          required_reviewers: [],
        },
      },
      {
        type: "required_status_checks",
        parameters: {
          do_not_enforce_on_create: false,
          // A pull request is checked against main as it is when it
          // merges: a checker fix, or an import that guards a file it
          // changes, applies to it (docs/operations/guardrails.md).
          strict_required_status_checks_policy: true,
          required_status_checks: ["gate"].map((context) => ({ context, integration_id: ACTIONS_APP })),
        },
      },
    ],
  }
}

/**
 * widgets-dist, site and gh-pages: no one creates, updates, deletes or
 * force-pushes them but a deploy key, with no other bypass. The only deploy
 * key is held in the `publication` environment for `main` alone, which
 * only publish.yml's `publish` job names (ADR 0031, decision 6): no other
 * branch, no older version of a workflow, and no token (the owner's
 * included) can push there. gh-pages isn't used: it stays shut.
 */
export function branchesRuleset() {
  return {
    name: "widgets-dist, site and gh-pages: the publication's deploy key only",
    target: "branch",
    enforcement: "active",
    conditions: { ref_name: { include: ["refs/heads/widgets-dist", "refs/heads/site", "refs/heads/gh-pages"], exclude: [] } },
    bypass_actors: [{ actor_type: "DeployKey", bypass_mode: "always" }],
    rules: [{ type: "creation" }, { type: "update" }, { type: "deletion" }, { type: "non_fast_forward" }],
  }
}

function main() {
  const which = process.argv[2]
  const ruleset = { main: mainRuleset, branches: branchesRuleset }[which]?.()
  if (!ruleset) {
    console.error("Usage: node scripts/guardrails/rulesets.mjs main | branches")
    process.exit(2)
  }
  console.log(JSON.stringify(ruleset, null, 2))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
