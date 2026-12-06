import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { dirname, join, posix } from "node:path"
import { test } from "node:test"

import { BUILTINS_ONLY, forbiddenRuns, holdsCredential, importsOf, splitJobs } from "./credential-jobs.mjs"

const ROOT = new URL("../../", import.meta.url)
const WORKFLOWS = new URL(".github/workflows/", ROOT)

const job = (text) => ({ name: "j", text })

test("every job that holds a credential runs only the guardrails' own code", () => {
  const credentialJobs = []
  for (const file of readdirSync(WORKFLOWS).filter((f) => /\.ya?ml$/.test(f))) {
    const { top, jobs } = splitJobs(readFileSync(new URL(file, WORKFLOWS), "utf8"))
    for (const j of jobs) {
      if (!holdsCredential(j, top)) continue
      credentialJobs.push(`${file}:${j.name}`)
      assert.deepEqual(forbiddenRuns(j), [], `${file}, job ${j.name}`)
    }
  }
  // The checks find the jobs that hold one; if a rename hides them, this says so.
  for (const known of ["release.yml:version-pr", "release.yml:publish", "deploy-apps.yml:release-widgets", "deploy-apps.yml:deploy", "template-canary.yml:canary", "labels.yml:sync", "unreleased-widgets.yml:write", "guardrails-rerun.yml:rerun", "owner-actions.yml:report"]) {
    assert.ok(credentialJobs.includes(known), `${known} holds a credential`)
  }
  // And the jobs that build hold none.
  for (const builder of ["release.yml:version-build", "release.yml:publish-build", "deploy-apps.yml:release-build", "deploy-apps.yml:build", "template-canary.yml:scaffold", "labels.yml:list", "unreleased-widgets.yml:find", "guardrails.yml:compute", "guardrails.yml:guardrails-main", "guardrails.yml:tests-main", "review-relay.yml:relay"]) {
    assert.ok(!credentialJobs.includes(builder), `${builder} holds no credential`)
  }
})

test("no workflow can report a check or a status by itself: the required ones are workflow jobs", () => {
  // main requires gate, guardrails and tests from GitHub Actions (ADR 0028,
  // decision 1). A token with checks: write or statuses: write, in a job that
  // runs a branch's code, could post one of those names as GitHub Actions.
  for (const file of readdirSync(WORKFLOWS).filter((f) => /\.ya?ml$/.test(f))) {
    const text = readFileSync(new URL(file, WORKFLOWS), "utf8")
    assert.doesNotMatch(text, /^\s*["']?(checks|statuses)["']?\s*:\s*["']?write\b|write-all|\{[^}\n]*\b(checks|statuses)["']?\s*:\s*["']?write/m, file)
    // Without a top-level permissions:, a job gets the repository's default token, which may write checks.
    assert.match(text, /^permissions:/m, `${file} sets permissions at the top`)
  }
})

test("each script a credential-holding job may run imports only Node's built-ins and the others of the list", () => {
  for (const script of BUILTINS_ONLY) {
    const { specs, problems } = importsOf(readFileSync(new URL(script, ROOT), "utf8"))
    assert.deepEqual(problems, [], script)
    for (const spec of specs) {
      if (spec.startsWith("node:")) continue
      const target = posix.normalize(posix.join(dirname(script), spec))
      assert.ok(spec.startsWith(".") && BUILTINS_ONLY.includes(target), `${script} imports ${spec}`)
    }
  }
})

test("a write permission, a secret or an environment is a credential; a read token isn't", () => {
  const top = "permissions:\n  contents: read\n"
  assert.equal(holdsCredential(job("    permissions:\n      contents: write\n"), top), true)
  assert.equal(holdsCredential(job("    permissions:\n      id-token: write\n"), top), true)
  assert.equal(holdsCredential(job("    environment: npm\n"), top), true)
  assert.equal(holdsCredential(job("      - run: x\n        env:\n          K: ${{ secrets.KEY }}\n"), top), true)
  assert.equal(holdsCredential(job("    permissions:\n      contents: read\n    env:\n      GH_TOKEN: ${{ github.token }}\n"), top), false)
  // The workflow's write permission, unless the job sets its own.
  assert.equal(holdsCredential(job("    steps: []\n"), "permissions:\n  contents: write\n"), true)
  assert.equal(holdsCredential(job("    permissions:\n      contents: read\n"), "permissions: write-all\n"), false)
  // Flow-style permissions, and secrets in the workflow's env.
  assert.equal(holdsCredential(job("    permissions: { contents: write }\n"), top), true)
  assert.equal(holdsCredential(job("    steps: []\n"), "env:\n  T: ${{ secrets.T }}\n"), true)
  // A comment grants nothing.
  assert.equal(holdsCredential(job("    # contents: write, later\n"), top), false)
  // No permissions at either level: the repository's default token, which may write.
  assert.equal(holdsCredential(job("    steps: []\n"), "on: push\n"), true)
})

test("installs, package runners and the repository's code are refused; the runner's tools aren't", () => {
  assert.deepEqual(forbiddenRuns(job("      - run: git push origin HEAD\n      - run: gh api repos/x/pulls\n      - run: node -e 'console.log(1)'\n      - run: tar -xzf a.tgz")), [])
  assert.deepEqual(forbiddenRuns(job("      - run: node scripts/widgets/labels-sync.mjs < l.json")), [])
  assert.deepEqual(forbiddenRuns(job("      - run: node src/scripts/widgets/release-check.mjs a b c d")), [])
  assert.deepEqual(forbiddenRuns(job("      - run: node -e 'const fs = require(\"fs\"); require(\"node:path\")'")), [])
  assert.deepEqual(forbiddenRuns(job("      - run: npm publish ./a.tgz --access public --ignore-scripts\n      - run: npm view a version")), [])
  for (const bad of [
    "      - run: pnpm install --frozen-lockfile",
    "      - uses: pnpm/action-setup@abc # v6",
    "      - run: npm ci",
    "      - run: npm create grist-widget@1.0.0 x",
    "      - run: npx something",
    "      - run: npm publish ./a.tgz",
    "      - run: node scripts/widgets/release.mjs dist",
    '      - run: out=$(node "scripts/widgets/labels.mjs")',
    "      - run: bash scripts/check-changeset.sh",
    "      - run: ./scripts/x.sh",
    "      - uses: ./.github/actions/setup",
    "      - uses: changesets/action@abc # v2",
    "      - uses: actions/github-script@abc # v8",
    "      - run: node -e \"import('./scripts/widgets/release.mjs')\"",
    "      - run: node -e \"require('./scripts/widgets/release.mjs')\"",
    "      - run: node -e 'require(process.argv[1])' x.js",
    "      - run: node --import ./x.mjs -e 1",
    "      - run: NODE_OPTIONS=--require=./x.js node -e 1",
    "      - run: make release",
    "      - run: python3 scripts/x.py",
    "      - run: git -c core.hooksPath=.githooks commit -m x",
    "      - run: node -e 'require(\"module\").createRequire(__filename)(\"./x.js\")'",
    "      - run: node -e 'require(\"vm\").runInThisContext(s)'",
    "      - run: node -e 'require(\"node:child_process\").execSync(c)'",
    '      - run: bash "$RUNNER_TEMP/in/x"',
    "      - run: |\n          set -e\n          sh run.sh",
    '      - run: |\n          "$RUNNER_TEMP/in/tool" --go',
    "      - run: cd x && ./configure",
    "      - run: tar -I ./x -xf a.tgz",
    "      - run: tar --to-command=sh -xzf a.tgz",
  ]) {
    assert.notDeepEqual(forbiddenRuns(job(bad)), [], bad)
  }
  // A sparse-checkout list names files, not commands; a run after it is still read.
  assert.deepEqual(forbiddenRuns(job("        with:\n          sparse-checkout: |\n            scripts/widgets/release.mjs\n          path: src\n      - run: git status")), [])
  assert.notDeepEqual(forbiddenRuns(job("          sparse-checkout: |\n            scripts/a.mjs\n      - run: ./scripts/a.mjs")), [])
  // A line that reads like a sparse-checkout list inside a run block is code.
  assert.notDeepEqual(forbiddenRuns(job("      - run: |\n          echo sparse-checkout: |\n          sparse-checkout: |\n            pnpm install")), [])
  // A shell's -c, and tar's own reading, run no file.
  assert.deepEqual(forbiddenRuns(job("      - run: bash -c 'git status'\n      - run: tar -C out -xzf a.tgz --no-same-owner")), [])
  // A comment may name what the job doesn't run.
  assert.deepEqual(forbiddenRuns(job("      # no pnpm install here\n      - run: git status")), [])
})

test("a workflow is read job by job, and an unexpected layout fails rather than slips past", () => {
  const { top, jobs } = splitJobs("on: push\npermissions: {}\njobs:\n  a:\n    runs-on: x\n  b:\n    runs-on: y\n")
  assert.match(top, /permissions/)
  assert.deepEqual(jobs.map((j) => j.name), ["a", "b"])
  assert.throws(() => splitJobs("on: push\n"), /jobs/)
  assert.throws(() => splitJobs("jobs:\n  a:\n    runs-on: x\nenv:\n  A: 1\n"), /top-level/)
  assert.throws(() => splitJobs("jobs:\n  a:\n    runs-on: x\n  b: { runs-on: y }\n"), /block/)
})

test("an import of a computed name is reported", () => {
  assert.deepEqual(importsOf('import fs from "node:fs"\nimport { a } from "./a.mjs"').specs, ["node:fs", "./a.mjs"])
  assert.deepEqual(importsOf("const m = await import(name)").problems, ["an import() of a computed name"])
  assert.deepEqual(importsOf('import { createRequire } from "node:module"').problems, ["createRequire, or a require of a computed name"])
  assert.equal(join("a", "b"), "a/b")
})
