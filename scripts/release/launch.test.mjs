// Who may launch release.yml and publish.yml, and from what main (ADR 0034):
// the guards' own bash, run as the runner runs it, and main-ci.mjs.

import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { ciVerdict, pushRun } from "./main-ci.mjs"

const SHA = "0123456789abcdef0123456789abcdef01234567"

/** The `run: |` script of the step named `name` in a workflow, dedented. */
function stepScript(workflow, name) {
  const lines = readFileSync(new URL(`../../.github/workflows/${workflow}`, import.meta.url), "utf8").split("\n")
  const at = lines.findIndex((l) => l.trim() === `- name: ${name}`)
  assert.ok(at >= 0, `${workflow}: no step "${name}"`)
  const run = lines.findIndex((l, i) => i > at && /^\s*run: \|$/.test(l))
  const body = []
  let indent = null
  for (const l of lines.slice(run + 1)) {
    if (!l.trim()) continue
    const lead = l.length - l.trimStart().length
    indent ??= lead
    if (lead < indent) break
    body.push(l.slice(indent))
  }
  return body.join("\n")
}

const GUARDS = [
  ["release.yml", "The maintainer or the release agent, from main, at main's tip"],
  ["release.yml", "The maintainer or the release agent launched this attempt"],
  ["publish.yml", "The maintainer or the release agent, from main, at main's tip"],
  ["publish.yml", "The maintainer or the release agent launched this attempt"],
]

test("only the maintainer or the release agent launch, or re-run, a release; an empty RELEASE_AGENT matches no one", () => {
  const cases = [
    // [actor, triggering actor, RELEASE_AGENT, passes]
    ["ArthurBlanchon", "arthurblanchon", "ai-agent-b", true],
    ["ai-agent-b", "ai-agent-b", "AI-Agent-B", true],
    // The maintainer re-runs a run the agent launched, and the other way round.
    ["ai-agent-b", "ArthurBlanchon", "ai-agent-b", true],
    ["ArthurBlanchon", "ai-agent-b", "ai-agent-b", true],
    // No release agent set: only the maintainer.
    ["ai-agent-b", "ai-agent-b", "", false],
    ["ArthurBlanchon", "ai-agent-b", "", false],
    ["ArthurBlanchon", "ArthurBlanchon", "", true],
    ["someone", "someone", "ai-agent-b", false],
    ["ai-agent-b", "someone", "ai-agent-b", false],
    ["", "", "", false],
  ]
  for (const [workflow, name] of GUARDS) {
    const script = stepScript(workflow, name)
    for (const [actor, triggering, agent, passes] of cases) {
      const env = { PATH: process.env.PATH, MAINTAINER: "ArthurBlanchon", RELEASE_AGENT: agent, GITHUB_ACTOR: actor, GITHUB_TRIGGERING_ACTOR: triggering, GITHUB_REF: "refs/heads/main", SHA, GITHUB_SHA: SHA, GITHUB_STEP_SUMMARY: "/dev/null" }
      const r = spawnSync("bash", ["-c", script], { env, encoding: "utf8" })
      assert.equal(r.status === 0, passes, `${workflow}, ${name}: ${actor}/${triggering} with RELEASE_AGENT="${agent}": ${r.stdout}${r.stderr}`)
    }
    // MAINTAINER unset: nobody, whoever RELEASE_AGENT names.
    const r = spawnSync("bash", ["-c", script], { env: { PATH: process.env.PATH, MAINTAINER: "", RELEASE_AGENT: "ai-agent-b", GITHUB_ACTOR: "ai-agent-b", GITHUB_TRIGGERING_ACTOR: "ai-agent-b", GITHUB_REF: "refs/heads/main", SHA, GITHUB_SHA: SHA }, encoding: "utf8" })
    assert.notEqual(r.status, 0, `${workflow}, ${name}: no MAINTAINER`)
  }
})

test("a release launches only once main's ci run for that push concluded success", () => {
  const run = (over) => ({ id: 1, run_number: 10, head_sha: SHA, event: "push", path: ".github/workflows/ci.yml", status: "completed", conclusion: "success", run_attempt: 1, html_url: "https://x/runs/1", ...over })
  // The newest push run of ci at that commit: not a pull request's, another commit's or another workflow's.
  const runs = [run({ id: 1, run_number: 10, conclusion: "failure" }), run({ id: 2, run_number: 11 }), run({ id: 3, run_number: 12, event: "pull_request" }), run({ id: 4, run_number: 13, head_sha: "f".repeat(40) }), run({ id: 5, run_number: 14, path: ".github/workflows/real-grist.yml" })]
  assert.equal(pushRun(runs, SHA).id, 2)
  assert.equal(pushRun([], SHA), null)
  assert.match(ciVerdict(null, SHA).message, /no ci run for the push.*wait for main's ci at this commit, then launch again/)
  assert.match(ciVerdict(run({ status: "in_progress", conclusion: null }), SHA).message, /in_progress.*wait for main's ci at this commit, then launch again/)
  assert.equal(ciVerdict(run({ status: "queued", conclusion: null }), SHA).ok, false)
  assert.equal(ciVerdict(run({ conclusion: "failure" }), SHA).ok, false)
  assert.equal(ciVerdict(run({ conclusion: "cancelled" }), SHA).ok, false)
  // A re-run that went green: GitHub reports the latest attempt.
  assert.deepEqual(ciVerdict(run({ run_attempt: 2 }), SHA), { ok: true, message: "main's ci at this commit: green, attempt 2 (https://x/runs/1)" })
})
