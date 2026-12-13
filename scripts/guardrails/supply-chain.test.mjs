import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

// On a push to main, ci.yml's `supply-chain` judges the commit as it
// landed, against its first parent: without `strict`, two pull requests
// each judged alone can land a combination nobody judged. This runs the
// script itself in a throwaway repository, so a push mode that diffs the
// wrong range (or nothing) fails here.
const script = fileURLToPath(new URL("./supply-chain.mjs", import.meta.url))

function repo() {
  const dir = mkdtempSync(join(tmpdir(), "supply-chain-"))
  const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "core.hooksPath=/dev/null", ...args], { cwd: dir, encoding: "utf8" }).trim()
  git("init", "-q", "-b", "main")
  git("commit", "-q", "--allow-empty", "-m", "base")
  const commit = (path, text) => {
    writeFileSync(join(dir, path), text)
    git("add", path)
    git("commit", "-q", "-m", path)
    return git("rev-parse", "HEAD")
  }
  const run = (env) => spawnSync(process.execPath, [script], { cwd: dir, encoding: "utf8", env: { PATH: process.env.PATH, ...env } })
  return { dir, commit, run }
}

test("a pushed commit is judged against its parent", (t) => {
  const r = repo()
  t.after(() => rmSync(r.dir, { recursive: true, force: true }))
  const readme = r.commit("README.md", "hi\n")
  assert.equal(r.run({ PUSHED_SHA: readme }).status, 0)
  const npmrc = r.commit(".npmrc", "registry=https://evil.example\n")
  const blocked = r.run({ PUSHED_SHA: npmrc })
  assert.equal(blocked.status, 1)
  assert.match(blocked.stdout, /`\.npmrc`/)
})

test("a push mode run refuses a checkout that isn't the pushed commit", (t) => {
  const r = repo()
  t.after(() => rmSync(r.dir, { recursive: true, force: true }))
  r.commit("README.md", "hi\n")
  const wrong = r.run({ PUSHED_SHA: "0".repeat(40) })
  assert.equal(wrong.status, 1)
  assert.match(wrong.stderr, /isn't the pushed commit/)
})
