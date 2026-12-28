// Who may launch release.yml and publish.yml, at which commit of main (ADR
// 0034): the guards' own bash, run as the runner runs it, launch.mjs on a
// git repository made here, and main-ci.mjs.

import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { test } from "node:test"

import { importsOf, splitJobs } from "../ci/credential-jobs.mjs"
import { gitIn, launchProblems, publishedSite, RUNS } from "./launch.mjs"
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
  ["release.yml", "The maintainer or the release agent, from main"],
  ["release.yml", "The maintainer or the release agent launched this attempt"],
  ["publish.yml", "The maintainer or the release agent, from main"],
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

/** A repository whose main holds a release commit, `sha`; `commit(files)` adds one on top (null removes a file), and returns its id. */
function repository() {
  const dir = mkdtempSync(join(tmpdir(), "launch-"))
  const git = gitIn(dir)
  const commit = (files) => {
    for (const [path, content] of Object.entries(files)) {
      const file = join(dir, path)
      mkdirSync(dirname(file), { recursive: true })
      if (content === null) rmSync(file)
      else writeFileSync(file, typeof content === "string" ? content : JSON.stringify(content))
    }
    git("add", "-A")
    git("-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "commit", "-q", "--allow-empty", "-m", "c")
    return git("rev-parse", "HEAD").trim()
  }
  git("init", "-q", "-b", "main")
  const before = commit({
    ".github/workflows/publish.yml": "on: a",
    ".github/workflows/release.yml": "on: a",
    "scripts/release/launch.mjs": "1",
    "pnpm-lock.yaml": "1",
    "packages/core/package.json": { name: "sdk", version: "0.1.0" },
    "apps/www/package.json": { name: "www", version: "0.1.0" },
    "widgets/map/package.json": { name: "map", version: "0.1.0", scripts: { test: "vitest" } },
    "widgets/map/src/App.tsx": "1",
  })
  const sha = commit({
    "packages/core/package.json": { name: "sdk", version: "0.2.0" },
    "apps/www/package.json": { name: "www", version: "0.2.0" },
    "widgets/map/package.json": { name: "map", version: "0.2.0", scripts: { test: "vitest" } },
  })
  return { dir, git, commit, before, sha }
}

test("a release launches at an older commit of main only while nothing it depends on moved", () => {
  /** What launching at the release commit says, for each kind, once `files` merged on top, one commit after the other. */
  const after = (...merges) => {
    const { git, commit, sha } = repository()
    const run = merges.map(commit).at(-1) ?? sha
    return Object.fromEntries(["site", "npm"].map((what) => [what, launchProblems(what, sha, run, git).join()]))
  }
  assert.deepEqual(after(), { site: "", npm: "" })
  // Ordinary work, and the next publication's versions, stop neither.
  assert.deepEqual(after({ "widgets/map/src/App.tsx": "2", "docs/a.md": "2", "apps/www/app/page.tsx": "2", "scripts/preview/x.mjs": "2", "README.md": "2", ".changeset/a.md": "x" }), { site: "", npm: "" })
  assert.deepEqual(after({ "apps/www/package.json": { name: "www", version: "0.2.1" }, "widgets/map/package.json": { name: "map", version: "0.3.0", scripts: { test: "vitest" } } }), { site: "", npm: "" })

  // The run is main's tip's: its workflow, or a script it calls, changed.
  assert.match(after({ ".github/workflows/publish.yml": "on: b" }).site, /main changed how it releases since .* \(\.github\/workflows\/publish\.yml\)/)
  assert.match(after({ "scripts/release/launch.mjs": "2" }).site, /changed how it releases/)
  assert.match(after({ ".github/workflows/release.yml": "on: b" }).npm, /changed how it releases/)
  assert.equal(after({ ".github/workflows/release.yml": "on: b" }).site, "")
  // The scripts that run as the release commit has them stop nothing.
  assert.deepEqual(after({ "scripts/build-site.mjs": "2", "scripts/widgets/release.mjs": "2", "scripts/release/approval-brief.mjs": "2" }), { site: "", npm: "" })

  // What npm would get is built from the run's commit: a package, the components a new widget starts with, the lockfile, a file no one listed.
  for (const files of [{ "packages/core/src/a.ts": "1" }, { "templates/t/a": "1" }, { "widgets/_shared/grist/a.tsx": "1" }, { "scripts/widgets/registry.mjs": "1" }, { "pnpm-lock.yaml": "2" }, { LICENSE: "1" }, { ".npmrc": "x=1" }]) {
    assert.match(after(files).npm, /main changed what npm's packages are made of/, Object.keys(files)[0])
    assert.equal(after(files).site, "", Object.keys(files)[0])
  }
  // Every workspace's package.json is read by the install: only its version may differ.
  assert.match(after({ "widgets/map/package.json": { name: "map", version: "0.2.0", scripts: { test: "vitest", postinstall: "x" } } }).npm, /widgets\/map\/package\.json/)
  assert.match(after({ "widgets/new/package.json": { name: "new", version: "0.1.0" } }).npm, /widgets\/new\/package\.json/)
  // Changed, then put back: the same content.
  assert.equal(after({ "pnpm-lock.yaml": "2" }, { "pnpm-lock.yaml": "1" }).npm, "")

  // A release taken back by a revert can't launch any more, even under a later raise.
  const site = (version) => ({ "apps/www/package.json": { name: "www", version } })
  assert.match(after(site("0.1.0")).site, /main lowered or removed a version .* \(apps\/www\/package\.json 0\.2\.0\)/)
  assert.match(after(site("0.1.0"), site("0.2.1")).site, /lowered or removed/)
  assert.match(after({ "widgets/map/package.json": { name: "map", version: "0.1.0", scripts: { test: "vitest" } } }).site, /widgets\/map\/package\.json 0\.2\.0/)
  assert.match(after({ "widgets/map/package.json": null }).site, /lowered or removed/)
})

test("a commit off main's line, a missing commit or a shallow clone refuses the launch", () => {
  const { dir, git, commit, before, sha } = repository()
  const run = commit({ "docs/a.md": "1" })
  // A pull request's own commit, brought in by a merge commit.
  git("checkout", "-q", "-b", "pr", sha)
  const side = commit({ "docs/b.md": "1" })
  git("checkout", "-q", "main")
  git("-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "merge", "-q", "--no-ff", "-m", "m", "pr")
  const tip = git("rev-parse", "HEAD").trim()
  assert.deepEqual(launchProblems("site", sha, tip, git), [])
  assert.match(launchProblems("site", side, tip, git).join(), /not on main's first-parent line/)
  // Newer than the run's own commit.
  assert.match(launchProblems("site", run, before, git).join(), /not on main's first-parent line/)
  assert.match(launchProblems("site", SHA, tip, git).join(), /not on main's first-parent line/)
  assert.throws(() => launchProblems("site", sha, SHA, git))
  const shallow = join(dir, "shallow")
  execFileSync("git", ["clone", "-q", "--depth", "3", `file://${dir}`, shallow], { stdio: "ignore" })
  assert.match(launchProblems("site", sha, tip, gitIn(shallow)).join(), /shallow/)
})

test("the site published, from the site branch's last commit", () => {
  const api = (refs, message) => (path) => (path.endsWith("/matching-refs/heads/site") ? refs : { message })
  const site = { ref: "refs/heads/site", object: { sha: SHA } }
  assert.equal(publishedSite("o/r", api([site], `Publish the site 0.2.0\n\nFrom ${SHA}.`)), "0.2.0")
  // No publication yet: a branch whose name only starts the same isn't it.
  assert.equal(publishedSite("o/r", api([{ ...site, ref: "refs/heads/site-old" }])), null)
  // Unreadable is not unpublished.
  assert.throws(() => publishedSite("o/r", () => { throw new Error("HTTP 502") }))
})

test("launch.mjs watches exactly what a run executes from its own commit: the scripts of `sha` were reviewed there", () => {
  const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8")
  for (const [what, workflow] of [["site", ".github/workflows/publish.yml"], ["npm", ".github/workflows/release.yml"]]) {
    const own = splitJobs(read(workflow)).jobs.filter(({ text }) => !text.includes("ref: ${{ inputs.sha }}"))
    const scripts = new Set(own.flatMap(({ text }) => [...text.matchAll(/\bnode (scripts\/\S+\.mjs)/g)].map((m) => m[1])))
    // A set grows while it is read: each script's own imports too.
    for (const script of scripts) for (const spec of importsOf(read(script)).specs.filter((i) => i.startsWith("."))) scripts.add(join(dirname(script), spec))
    assert.deepEqual([workflow, ...[...scripts].sort()], RUNS[what])
  }
})

test("publish.yml builds and publishes the commit launched; release.yml the run's own, which npm's provenance names", () => {
  /** What each job of a workflow checks out: its `ref`, or null for the run's own commit. */
  const refs = (workflow) =>
    Object.fromEntries(
      splitJobs(readFileSync(new URL(`../../.github/workflows/${workflow}`, import.meta.url), "utf8")).jobs.map(({ name, text }) => [
        name,
        text.split(/^ {6}- /m).filter((step) => /uses: actions\/checkout@/.test(step)).map((step) => /^ +ref: (.+)$/m.exec(step)?.[1] ?? null),
      ]),
    )
  const sha = "${{ inputs.sha }}"
  assert.deepEqual(refs("publish.yml"), { plan: [null], build: [sha], brief: [sha, "widgets-dist"], publish: [sha, "widgets-dist", "widgets-dist"] })
  assert.deepEqual(refs("release.yml"), { plan: [null], "publish-build": [null], brief: [sha], publish: [null] })
  assert.match(readFileSync(new URL("../../.github/workflows/release.yml", import.meta.url), "utf8"), /git\/refs" -f "ref=refs\/tags\/\$tag" -f "sha=\$GITHUB_SHA"/)
})
