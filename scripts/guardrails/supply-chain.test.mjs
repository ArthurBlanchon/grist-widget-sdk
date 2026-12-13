import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

// ci.yml's `supply-chain`, run as a script in a throwaway repository: on a
// pull request it judges the merge commit's second parent against main; on
// a push to main, the commit as it landed, failing only on what its own
// pull request didn't raise. A range diffed backwards, or not at all, fails
// here; a grep of ci.yml wouldn't see it.
const script = fileURLToPath(new URL("./supply-chain.mjs", import.meta.url))

function repo(t) {
  const dir = mkdtempSync(join(tmpdir(), "supply-chain-"))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "core.hooksPath=/dev/null", ...args], { cwd: dir, encoding: "utf8" }).trim()
  git("init", "-q", "-b", "main")
  git("remote", "add", "origin", dir)
  git("commit", "-q", "--allow-empty", "-m", "base")
  const commit = (path, text, subject = path) => {
    writeFileSync(join(dir, path), text)
    git("add", path)
    git("commit", "-q", "-m", subject)
    return git("rev-parse", "HEAD")
  }
  const run = (env) => spawnSync(process.execPath, [script], { cwd: dir, encoding: "utf8", env: { PATH: process.env.PATH, ...env } })
  return { git, commit, run }
}

const NPMRC = ["npmrc", "registry=https://evil.example\n"]

test("a pull request's merge commit is judged by its second parent against main", (t) => {
  const r = repo(t)
  r.git("checkout", "-q", "-b", "pr")
  const pr = r.commit(".npmrc", NPMRC[1])
  r.git("checkout", "-q", "main")
  r.commit("README.md", "hi\n")
  r.git("merge", "-q", "--no-ff", "-m", "merge", "pr")
  const blocked = r.run({ HEAD_SHA: pr })
  assert.equal(blocked.status, 1)
  assert.match(blocked.stdout, /`\.npmrc`/)

  r.git("checkout", "-q", "-b", "docs", "main~1")
  const docs = r.commit("docs.md", "ok\n")
  r.git("checkout", "-q", "--detach", "main")
  r.git("merge", "-q", "--no-ff", "-m", "merge", docs)
  assert.equal(r.run({ HEAD_SHA: docs }).status, 0)
})

test("a pushed commit fails on what its pull request didn't raise", (t) => {
  const r = repo(t)
  const readme = r.commit("README.md", "hi\n", "docs (#1)")
  assert.equal(r.run({ PUSHED_SHA: readme }).status, 0)
  // Pull request #2 changed only a doc; what landed holds an .npmrc nobody judged.
  r.git("checkout", "-q", "-b", "pr2")
  r.commit("docs.md", "ok\n")
  r.git("update-ref", "refs/pull/2/head", "HEAD")
  r.git("checkout", "-q", "main")
  const combined = r.commit(".npmrc", NPMRC[1], "docs (#2)")
  const blocked = r.run({ PUSHED_SHA: combined })
  assert.equal(blocked.status, 1)
  assert.match(blocked.stdout, /`\.npmrc`/)
})

test("a pushed commit the maintainer merged past the block passes, and says so", (t) => {
  const r = repo(t)
  r.git("checkout", "-q", "-b", "pr3")
  r.commit(".npmrc", NPMRC[1])
  r.git("update-ref", "refs/pull/3/head", "HEAD")
  r.git("checkout", "-q", "main")
  const landed = r.commit(".npmrc", NPMRC[1], "registry (#3)")
  const passed = r.run({ PUSHED_SHA: landed })
  assert.equal(passed.status, 0)
  assert.match(passed.stdout, /maintainer merged past them:\n\n- `\.npmrc`/)
})

test("a push mode run refuses a checkout that isn't the pushed commit", (t) => {
  const r = repo(t)
  r.commit("README.md", "hi\n")
  const wrong = r.run({ PUSHED_SHA: "0".repeat(40) })
  assert.equal(wrong.status, 1)
  assert.match(wrong.stderr, /isn't the pushed commit/)
})
