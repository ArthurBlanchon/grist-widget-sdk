import assert from "node:assert/strict"
import { test } from "node:test"

import { ACTIONS_APP, ghPagesRuleset, mainRuleset, releaseRuleset } from "./rulesets.mjs"

test("main: no bypass, gate from Actions, guardrails and tests from the check App only", () => {
  const r = mainRuleset("4242")
  assert.deepEqual(r.bypass_actors, [])
  assert.deepEqual(r.conditions.ref_name.include, ["~DEFAULT_BRANCH"])
  const checks = r.rules.find((x) => x.type === "required_status_checks").parameters.required_status_checks
  assert.deepEqual(checks, [
    { context: "gate", integration_id: ACTIONS_APP },
    { context: "guardrails", integration_id: 4242 },
    { context: "tests", integration_id: 4242 },
  ])
  for (const type of ["deletion", "non_fast_forward", "pull_request"]) assert.ok(r.rules.some((x) => x.type === type), type)
  assert.throws(() => mainRuleset(undefined), /numeric id/)
})

test("release branches: only the release App creates, updates or deletes them", () => {
  const r = releaseRuleset(77)
  assert.deepEqual(r.bypass_actors, [{ actor_id: 77, actor_type: "Integration", bypass_mode: "always" }])
  assert.deepEqual(r.conditions.ref_name.include, ["refs/heads/changeset-release/**", "refs/heads/widgets-dist"])
  assert.deepEqual(r.rules.map((x) => x.type), ["creation", "update", "deletion", "non_fast_forward"])
  assert.throws(() => releaseRuleset("x"), /numeric id/)
})

test("gh-pages: no deletion, no force push, no bypass", () => {
  const r = ghPagesRuleset()
  assert.deepEqual(r.bypass_actors, [])
  assert.deepEqual(r.rules.map((x) => x.type), ["deletion", "non_fast_forward"])
})
