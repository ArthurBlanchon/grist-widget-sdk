import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

// ci.yml's `supply-chain` runs main's checker, but the job itself is the
// pull request's ci.yml: a mistake there (an `if:` copied from the other
// jobs, a `needs`, `continue-on-error`) would turn the install's defences
// off. `gate` fails when it doesn't succeed on a pull request.
const yml = readFileSync(new URL("../../.github/workflows/ci.yml", import.meta.url), "utf8")
const job = (name) => {
  const start = yml.indexOf(`\n  ${name}:\n`)
  assert.ok(start >= 0, name)
  const rest = yml.slice(start + 1)
  const end = rest.slice(1).search(/\n {2}[a-z][a-z0-9-]*:\n/)
  return end === -1 ? rest : rest.slice(0, end + 2)
}

test("supply-chain runs on every pull request, alone, with main's checker", () => {
  const j = job("supply-chain")
  assert.match(j, /^ {4}if: github\.event_name == 'pull_request'$/m)
  for (const word of ["needs:", "continue-on-error", "workflow_dispatch"]) assert.ok(!j.includes(word), word)
  assert.match(j, /worktree add --quiet --detach "\$RUNNER_TEMP\/base" HEAD\^1/)
  // main's copy only: never the pull request's own, whatever it adds.
  assert.match(j, /^ {10}HEAD_SHA="\$PR_HEAD" node "\$RUNNER_TEMP\/base\/scripts\/guardrails\/supply-chain\.mjs"$/m)
  assert.equal(j.match(/\bnode /g).length, 1)
})

test("gate fails on a pull request unless supply-chain succeeded", () => {
  const g = job("gate")
  assert.match(g, /SUPPLY_CHAIN: \$\{\{ github\.event_name != 'pull_request' \|\| needs\.supply-chain\.result == 'success' \}\}/)
  assert.match(g, /if \[ "\$SUPPLY_CHAIN" != "true" \]; then[\s\S]*?exit 1/)
})
