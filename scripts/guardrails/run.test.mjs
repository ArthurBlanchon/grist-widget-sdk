import assert from "node:assert/strict"
import { test } from "node:test"

import { checkRun, parseNameStatus, registryUrl } from "./run.mjs"

test("git's -z name-status, a path with spaces or newlines kept whole", () => {
  assert.deepEqual(parseNameStatus("M\0a b.md\0A\0x\ny\0D\0z\0"), [
    { status: "M", path: "a b.md" },
    { status: "A", path: "x\ny" },
    { status: "D", path: "z" },
  ])
})

test("a registry URL only for an npm package name", () => {
  assert.equal(registryUrl("react"), "https://registry.npmjs.org/react")
  assert.equal(registryUrl("@types/node"), "https://registry.npmjs.org/@types%2fnode")
  for (const bad of ["../x", "a/b/c", "@s/../x", "React", "x?y", "x#y", "", "@/x"]) assert.throws(() => registryUrl(bad), /not an npm package name/, bad)
})

test("a run checks only its own head commit, of a pull request into the default branch", () => {
  const sha = "a".repeat(40)
  const pr = (head = sha, base = "main") => ({ head: { sha: head }, base: { ref: base } })
  const run = { headSha: sha, baseRef: "main", defaultBranch: "main" }
  assert.doesNotThrow(() => checkRun(pr(), run))
  assert.throws(() => checkRun(pr("b".repeat(40)), run), /head is now/)
  assert.throws(() => checkRun(pr(sha, "evil"), { ...run, baseRef: "evil" }), /only for a pull request into main/)
  assert.throws(() => checkRun(pr(sha, "evil"), run), /only for a pull request into main/)
  assert.throws(() => checkRun(pr(), { ...run, defaultBranch: "" }), /only for a pull request into/)
  assert.throws(() => checkRun(pr(), { ...run, headSha: "" }), /no head commit/)
})
