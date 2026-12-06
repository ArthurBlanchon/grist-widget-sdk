import assert from "node:assert/strict"
import { test } from "node:test"

import { checkRun, mergedTip, parseRawDiff, registryUrl, testsResult } from "./run.mjs"

test("git's -z raw diff, a path with spaces or newlines kept whole, with its mode", () => {
  const z = (a, b, st) => `:${a} ${b} ${"1".repeat(40)} ${"2".repeat(40)} ${st}`
  assert.deepEqual(parseRawDiff(`${z("100644", "100644", "M")}\0a b.md\0${z("000000", "120000", "A")}\0x\ny\0${z("100644", "000000", "D")}\0z\0`), [
    { status: "M", path: "a b.md", mode: "100644" },
    { status: "A", path: "x\ny", mode: "120000" },
    { status: "D", path: "z", mode: "000000" },
  ])
  assert.deepEqual(parseRawDiff(""), [])
  assert.throws(() => parseRawDiff("M\0a\0"), /couldn't be read/)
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

test("a run reads the merge commit of its own head into main's tip, nothing else", () => {
  const [merge, tip, head] = ["a", "b", "d"].map((c) => c.repeat(40))
  const other = "c".repeat(40)
  assert.equal(mergedTip(`${merge} ${tip} ${head}\n`, head), tip)
  // The head checked out itself (one parent), a merge of another head, or
  // an octopus: no result.
  assert.throws(() => mergedTip(`${head} ${tip}\n`, head), /isn't the merge commit/)
  assert.throws(() => mergedTip(`${merge} ${tip} ${other}\n`, head), /isn't the merge commit/)
  assert.throws(() => mergedTip(`${merge} ${tip} ${head} ${other}\n`, head), /isn't the merge commit/)
  assert.throws(() => mergedTip(`${merge} x ${head}\n`, head), /isn't the merge commit/)
})

test("fewer tests fail unless the maintainer approved the head commit", () => {
  const head = "a".repeat(40)
  assert.equal(testsResult([], false, head).conclusion, "success")
  const red = testsResult(["x.test.ts: 2 fewer test calls\n"], false, head)
  assert.equal(red.conclusion, "failure")
  assert.match(red.title, /needs the maintainer's approving review of aaaaaaa/)
  assert.doesNotMatch(red.summary, /\n$/)
  assert.equal(testsResult(["x.test.ts: 2 fewer test calls"], true, head).conclusion, "success")
})
