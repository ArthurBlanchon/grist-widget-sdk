import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

// ci.yml's `supply-chain` runs main's checker, but the job itself is the
// pull request's ci.yml: a mistake there (an `if:` copied from the other
// jobs, a `needs`, `continue-on-error`) would turn the install's defences
// off. `gate` fails when it doesn't succeed, on a pull request or on main.
const yml = readFileSync(new URL("../../.github/workflows/ci.yml", import.meta.url), "utf8")
const job = (name) => {
  const start = yml.indexOf(`\n  ${name}:\n`)
  assert.ok(start >= 0, name)
  const rest = yml.slice(start + 1)
  const end = rest.slice(1).search(/\n {2}[a-z][a-z0-9-]*:\n/)
  return end === -1 ? rest : rest.slice(0, end + 2)
}

test("supply-chain runs on every pull request and every push, alone, with main's checker", () => {
  const j = job("supply-chain")
  for (const word of ["if:", "needs:", "continue-on-error", "workflow_dispatch"]) assert.ok(!j.includes(word), word)
  assert.match(j, /worktree add --quiet --detach "\$RUNNER_TEMP\/base" HEAD\^1/)
  // main's copy only (the parent's, on a push): never the change's own, whatever it adds.
  assert.match(j, /^ {12}HEAD_SHA="\$PR_HEAD" node "\$RUNNER_TEMP\/base\/scripts\/guardrails\/supply-chain\.mjs"$/m)
  assert.match(j, /^ {12}GH_TOKEN="\$TOKEN" PUSHED_SHA="\$GITHUB_SHA" node "\$RUNNER_TEMP\/base\/scripts\/guardrails\/supply-chain\.mjs"$/m)
  // Its token reads, and only that.
  assert.match(j, /^ {4}permissions:\n {6}contents: read +#[^\n]*\n {6}checks: read +#[^\n]*\n {6}pull-requests: read +#[^\n]*\n/m)
  assert.equal(j.match(/\bnode /g).length, 2)
})

test("gate fails unless supply-chain succeeded, on a pull request and on main", () => {
  const g = job("gate")
  assert.match(g, /SUPPLY_CHAIN: \$\{\{ needs\.supply-chain\.result == 'success' \}\}/)
  assert.match(g, /if \[ "\$SUPPLY_CHAIN" != "true" \]; then[\s\S]*?exit 1/)
})
