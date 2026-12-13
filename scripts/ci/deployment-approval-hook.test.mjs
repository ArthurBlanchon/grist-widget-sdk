// .claude/hooks/no-deployment-approval.mjs, which .claude/settings.json runs
// before each shell or MCP tool call (ADR 0027, decision 8; ADR 0034): it
// refuses reviewing a deployment, cancelling a run and changing a repository
// variable, and lets launching a release, reading, and everything else,
// through.

import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

import { refusal } from "../../.claude/hooks/no-deployment-approval.mjs"

const HOOK = fileURLToPath(new URL("../../.claude/hooks/no-deployment-approval.mjs", import.meta.url))
const bash = (command) => refusal({ tool_name: "Bash", tool_input: { command } })
const RUN = "repos/ArthurBlanchon/grist-widget-sdk/actions/runs/123"

test("reviewing a deployment is refused, however gh, curl or a script sends it", () => {
  for (const command of [
    `gh api -X POST ${RUN}/pending_deployments -f state=approved -F 'environment_ids[]=1' -f comment=ok`,
    `gh api --method=POST ${RUN}/pending_deployments --input body.json`,
    `gh api ${RUN}/pending_deployments -f state=rejected`,
    `gh api ${RUN}/pending_deployments --raw-field state=approved`,
    `gh api -X POST ${RUN}/deployment_protection_rule -f environment_name=widgets-dist -f state=approved`,
    `curl -X POST -H "Authorization: Bearer $T" https://api.github.com/${RUN}/pending_deployments -d '{"state":"approved"}'`,
    `curl https://api.github.com/${RUN}/pending_deployments --data @body.json`,
    `node -e 'fetch("https://api.github.com/${RUN}/pending_deployments", { method: "POST" })'`,
    `gh run cancel 123`,
    `gh api -X POST ${RUN}/cancel`,
    `gh api -X POST ${RUN}/force-cancel`,
  ]) {
    assert.match(bash(command) ?? "", /never approves, rejects or cancels a deployment/, command)
  }
  assert.ok(refusal({ tool_name: "mcp__github__actions_run_trigger", tool_input: { method: "approve", path: `${RUN}/pending_deployments` } }))
  assert.ok(refusal({ tool_name: "mcp__github__cancel_workflow_run", tool_input: { run_id: 123 } }))
})

test("changing a repository variable is refused: MAINTAINER and RELEASE_AGENT say who launches", () => {
  for (const command of [
    `gh api -X POST repos/o/r/actions/variables -f name=MAINTAINER -f value=ai-agent-b`,
    `gh api -X PATCH repos/o/r/actions/variables/RELEASE_AGENT -f value=someone`,
    `gh api -X DELETE repos/o/r/actions/variables/RELEASE_AGENT`,
    `gh api repos/o/r/actions/variables -f name=SITE_URL -f value=https://x`,
    `gh api -X PUT repos/o/r/environments/npm/variables/X -f value=1`,
    `curl -X PATCH https://api.github.com/repos/o/r/actions/variables/DEV_URL -d '{"value":"x"}'`,
    `gh variable set MAINTAINER --body ai-agent-b`,
    `gh variable set RELEASE_AGENT --body ai-agent-b`,
    `gh variable delete DEV_URL`,
    `gh -R o/r variable set RELEASE_AGENT --body x`,
    `cd x && gh variable set SITE_URL --body https://x`,
  ]) {
    assert.match(bash(command) ?? "", /never changes a repository variable/, command)
  }
  assert.ok(refusal({ tool_name: "mcp__x__set_repository_variable", tool_input: { name: "RELEASE_AGENT", value: "x" } }))
  assert.ok(refusal({ tool_name: "mcp__x__api", tool_input: { method: "PATCH", path: "repos/o/r/actions/variables/MAINTAINER" } }))
  // Reading them goes through, and so does text that only mentions them.
  assert.equal(bash("gh api repos/o/r/actions/variables/MAINTAINER"), null)
  assert.equal(bash("gh variable list"), null)
  assert.equal(bash(`cat > notes.md <<'EOF'\nThe maintainer sets it:\n\n    gh variable set RELEASE_AGENT --body ai-agent-b\nEOF`), null)
  assert.equal(refusal({ tool_name: "mcp__github__add_issue_comment", tool_input: { body: "Set the RELEASE_AGENT variable, then update" } }), null)
})

test("launching a release or a publication goes through: the agent launches, the maintainer approves (ADR 0034)", () => {
  const SHA = "0123456789abcdef0123456789abcdef01234567"
  for (const command of [
    `gh workflow run release.yml --ref main -f sha=${SHA}`,
    `gh workflow run publish.yml --ref main -f sha=${SHA}`,
    `gh api -X POST repos/ArthurBlanchon/grist-widget-sdk/actions/workflows/release.yml/dispatches -f ref=main -f inputs[sha]=${SHA}`,
    `gh run rerun 123 --failed`,
    "gh workflow run real-grist.yml",
  ]) {
    assert.equal(bash(command), null, command)
  }
  assert.equal(refusal({ tool_name: "mcp__github__actions_run_trigger", tool_input: { method: "run_workflow", workflow_id: "release.yml", ref: "main" } }), null)
})

test("reading them, and everything else, goes through", () => {
  for (const command of [
    `gh api ${RUN}/pending_deployments`,
    `gh api -X GET ${RUN}/pending_deployments -f per_page=1`,
    `gh api ${RUN}/pending_deployments --jq '.[].environment.name'`,
    `curl -s https://api.github.com/${RUN}/pending_deployments`,
    "grep -rn pending_deployments docs/ .claude/",
    "git push -u origin claude/x",
    `gh api -X POST repos/ArthurBlanchon/grist-widget-sdk/issues/1/comments -F body=@c.md`,
    "gh run view 123 --log-failed",
  ]) {
    assert.equal(bash(command), null, command)
  }
  assert.equal(refusal({ tool_name: "Read", tool_input: { file_path: "docs/operations/site-deploy.md" } }), null)
  assert.equal(refusal({ tool_name: "mcp__github__get_job_logs", tool_input: { job_id: 1 } }), null)
})

test("run as Claude Code runs it, it exits 2 with its reason, or 0", () => {
  const run = (input) => spawnSync(process.execPath, [HOOK], { input: JSON.stringify(input), encoding: "utf8" })
  const refused = run({ tool_name: "Bash", tool_input: { command: `gh api ${RUN}/pending_deployments -f state=approved` } })
  assert.equal(refused.status, 2)
  assert.match(refused.stderr, /never approves/)
  assert.equal(run({ tool_name: "Bash", tool_input: { command: "ls" } }).status, 0)
  assert.equal(spawnSync(process.execPath, [HOOK], { input: "not json", encoding: "utf8" }).status, 0)
})

test(".claude/settings.json runs it before every shell and MCP tool call", () => {
  const settings = JSON.parse(readFileSync(new URL("../../.claude/settings.json", import.meta.url), "utf8"))
  const entries = settings.hooks.PreToolUse.filter((e) => e.hooks.some((h) => h.command.includes(".claude/hooks/no-deployment-approval.mjs")))
  assert.equal(entries.length, 1)
  const matcher = new RegExp(`^(?:${entries[0].matcher})$`)
  for (const tool of ["Bash", "mcp__github__actions_run_trigger"]) assert.ok(matcher.test(tool), tool)
  // Tracked, so every session in a checkout loads it.
  const tracked = execFileSync("git", ["ls-files", ".claude/settings.json", ".claude/hooks/no-deployment-approval.mjs"], { cwd: fileURLToPath(new URL("../../", import.meta.url)), encoding: "utf8" })
  assert.equal(tracked.trim().split("\n").length, 2)
})
