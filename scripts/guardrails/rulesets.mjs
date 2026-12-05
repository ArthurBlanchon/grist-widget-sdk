#!/usr/bin/env node
// node scripts/guardrails/rulesets.mjs main --check-app <id>
// node scripts/guardrails/rulesets.mjs release --release-app <id>
// node scripts/guardrails/rulesets.mjs gh-pages
//
// The rulesets ADR 0028 (decision 1) asks for, as the JSON GitHub's REST API
// takes. The maintainer applies them (administration is theirs alone):
// docs/operations/guardrails.md gives the commands. Node's built-ins only.

import { pathToFileURL } from "node:url"

/** GitHub Actions' App: `gate` comes from it. */
export const ACTIONS_APP = 15368

const id = (value, what) => {
  if (!/^\d+$/.test(String(value ?? ""))) throw new Error(`${what}: an App's numeric id`)
  return Number(value)
}

/**
 * main: a pull request, `gate` from GitHub Actions and `guardrails` and
 * `tests` from the check App only (a status of the same name from anyone
 * else doesn't count), no bypass, no deletion, no force push. `review` joins
 * at step 3.
 */
export function mainRuleset(checkApp) {
  const app = id(checkApp, "--check-app")
  return {
    name: "Protect default(main) branch",
    target: "branch",
    enforcement: "active",
    conditions: { ref_name: { include: ["~DEFAULT_BRANCH"], exclude: [] } },
    bypass_actors: [],
    rules: [
      { type: "deletion" },
      { type: "non_fast_forward" },
      {
        type: "pull_request",
        parameters: {
          allowed_merge_methods: ["merge", "squash", "rebase"],
          dismiss_stale_reviews_on_push: false,
          require_code_owner_review: false,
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
          strict_required_status_checks_policy: false,
          required_status_checks: [
            { context: "gate", integration_id: ACTIONS_APP },
            { context: "guardrails", integration_id: app },
            { context: "tests", integration_id: app },
          ],
        },
      },
    ],
  }
}

/** changeset-release/** and widgets-dist: created, updated and deleted by the release App only. */
export function releaseRuleset(releaseApp) {
  return {
    name: "Release branches: the release App only",
    target: "branch",
    enforcement: "active",
    conditions: { ref_name: { include: ["refs/heads/changeset-release/**", "refs/heads/widgets-dist"], exclude: [] } },
    bypass_actors: [{ actor_id: id(releaseApp, "--release-app"), actor_type: "Integration", bypass_mode: "always" }],
    rules: [{ type: "creation" }, { type: "update" }, { type: "deletion" }, { type: "non_fast_forward" }],
  }
}

/** gh-pages: no deletion, no force push. */
export function ghPagesRuleset() {
  return {
    name: "gh-pages: no deletion or force push",
    target: "branch",
    enforcement: "active",
    conditions: { ref_name: { include: ["refs/heads/gh-pages"], exclude: [] } },
    bypass_actors: [],
    rules: [{ type: "deletion" }, { type: "non_fast_forward" }],
  }
}

function main() {
  const [which, flag, value] = process.argv.slice(2)
  const rulesets = {
    main: () => (flag === "--check-app" ? mainRuleset(value) : null),
    release: () => (flag === "--release-app" ? releaseRuleset(value) : null),
    "gh-pages": () => ghPagesRuleset(),
  }
  const ruleset = rulesets[which]?.()
  if (!ruleset) {
    console.error("Usage: node scripts/guardrails/rulesets.mjs main --check-app <id> | release --release-app <id> | gh-pages")
    process.exit(2)
  }
  console.log(JSON.stringify(ruleset, null, 2))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main()
  } catch (e) {
    console.error(e.message)
    process.exit(2)
  }
}
