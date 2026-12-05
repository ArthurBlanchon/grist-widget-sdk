import assert from "node:assert/strict"
import { test } from "node:test"

import { checkRuns } from "./post-checks.mjs"

const encode = (o) => Buffer.from(JSON.stringify(o)).toString("base64")

test("the result's two checks are posted as computed", () => {
  const result = {
    guardrails: { conclusion: "action_required", title: "Guardrail", summary: "- `x`" },
    tests: { conclusion: "success", title: "Tests", summary: "ok" },
  }
  assert.deepEqual(checkRuns(encode(result)), [
    { name: "guardrails", conclusion: "action_required", title: "Guardrail", summary: "- `x`" },
    { name: "tests", conclusion: "success", title: "Tests", summary: "ok" },
  ])
})

test("a result missing, malformed or with another conclusion fails closed", () => {
  for (const bad of [undefined, "", "not base64 JSON", encode({}), encode({ guardrails: { conclusion: "neutral", title: "", summary: "" } }), encode({ guardrails: { conclusion: "success", title: 1, summary: "" } })]) {
    assert.equal(checkRuns(bad)[0].conclusion, "failure")
  }
  const long = checkRuns(encode({ guardrails: { conclusion: "success", title: "t".repeat(500), summary: "s".repeat(70_000) } }))[0]
  assert.equal(long.title.length, 200)
  assert.equal(long.summary.length, 60_000)
})
