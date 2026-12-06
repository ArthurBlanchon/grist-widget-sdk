import assert from "node:assert/strict"
import { test } from "node:test"

import { ACTIONS_APP, branchesRuleset, mainRuleset } from "./rulesets.mjs"

test("main: no bypass, and gate, guardrails-main and tests-main from GitHub Actions only", () => {
  const r = mainRuleset()
  assert.deepEqual(r.bypass_actors, [])
  assert.deepEqual(r.conditions.ref_name.include, ["~DEFAULT_BRANCH"])
  const checks = r.rules.find((x) => x.type === "required_status_checks").parameters.required_status_checks
  assert.deepEqual(checks, [
    { context: "gate", integration_id: ACTIONS_APP },
    { context: "guardrails-main", integration_id: ACTIONS_APP },
    { context: "tests-main", integration_id: ACTIONS_APP },
  ])
  for (const type of ["deletion", "non_fast_forward", "pull_request"]) assert.ok(r.rules.some((x) => x.type === type), type)
  // Up to date with main before it merges: checked against main as it is.
  assert.equal(r.rules.find((x) => x.type === "required_status_checks").parameters.strict_required_status_checks_policy, true)
})

test("widgets-dist and gh-pages: only a deploy key creates, updates, deletes or force-pushes them", () => {
  const r = branchesRuleset()
  assert.deepEqual(r.bypass_actors, [{ actor_type: "DeployKey", bypass_mode: "always" }])
  assert.deepEqual(r.conditions.ref_name.include, ["refs/heads/widgets-dist", "refs/heads/gh-pages"])
  assert.deepEqual(r.rules.map((x) => x.type), ["creation", "update", "deletion", "non_fast_forward"])
})
