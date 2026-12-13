import assert from "node:assert/strict"
import { execFileSync, spawn } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { createServer } from "node:http"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

// ci.yml's `supply-chain`, run as a script in a throwaway repository: on a
// pull request it judges the merge commit's second parent against main; on
// a push to main, the commit as it landed, passing what it finds only when
// the maintainer merged its pull request past a failed supply-chain. A
// range diffed backwards, or not at all, or a bypass read from the wrong
// answer, fails here; a grep of ci.yml wouldn't see it.
const script = fileURLToPath(new URL("./supply-chain.mjs", import.meta.url))

function repo(t) {
  const dir = mkdtempSync(join(tmpdir(), "supply-chain-"))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "core.hooksPath=/dev/null", ...args], { cwd: dir, encoding: "utf8" }).trim()
  git("init", "-q", "-b", "main")
  git("commit", "-q", "--allow-empty", "-m", "base")
  const commit = (path, text) => {
    writeFileSync(join(dir, path), text)
    git("add", path)
    git("commit", "-q", "-m", path)
    return git("rev-parse", "HEAD")
  }
  const run = (env) =>
    new Promise((resolve) => {
      const child = spawn(process.execPath, [script], { cwd: dir, env: { PATH: process.env.PATH, GITHUB_REPOSITORY: "o/r", GH_TOKEN: "t", ...env } })
      let stdout = ""
      let stderr = ""
      child.stdout.on("data", (d) => (stdout += d))
      child.stderr.on("data", (d) => (stderr += d))
      child.on("close", (status) => resolve({ status, stdout, stderr }))
    })
  return { git, commit, run }
}

/** A fake GitHub API: the pull request merged as `sha`, and its head's supply-chain conclusion. */
async function github(t, { sha, conclusion, status = 200 }) {
  const server = createServer((req, res) => {
    res.setHeader("content-type", "application/json")
    if (status !== 200) return res.writeHead(status).end("{}")
    // An open pull request that only contains the commit comes first, blocked: it is not the one merged.
    const pulls = [
      { number: 8, merge_commit_sha: "0".repeat(40), head: { sha: "e".repeat(40) } },
      { number: 7, merge_commit_sha: sha, head: { sha: "f".repeat(40) } },
    ]
    if (req.url === `/repos/o/r/commits/${sha}/pulls`) return res.end(JSON.stringify(pulls))
    const runs = { ["e".repeat(40)]: "failure", ["f".repeat(40)]: conclusion }
    const head = req.url.match(/^\/repos\/o\/r\/commits\/([0-9a-f]{40})\/check-runs\?check_name=supply-chain&/)?.[1]
    if (head in runs) return res.end(JSON.stringify({ check_runs: [{ name: "supply-chain", app: { slug: "github-actions" }, conclusion: runs[head] }] }))
    res.writeHead(404).end("{}")
  })
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
  t.after(() => server.close())
  return `http://127.0.0.1:${server.address().port}`
}

const NPMRC = "registry=https://evil.example\n"

test("a pull request's merge commit is judged by its second parent against main", async (t) => {
  const r = repo(t)
  r.git("checkout", "-q", "-b", "pr")
  const pr = r.commit(".npmrc", NPMRC)
  r.git("checkout", "-q", "main")
  r.commit("README.md", "hi\n")
  r.git("merge", "-q", "--no-ff", "-m", "merge", "pr")
  const blocked = await r.run({ HEAD_SHA: pr })
  assert.equal(blocked.status, 1)
  assert.match(blocked.stdout, /`\.npmrc`/)

  r.git("checkout", "-q", "-b", "docs", "main~1")
  const docs = r.commit("docs.md", "ok\n")
  r.git("checkout", "-q", "--detach", "main")
  r.git("merge", "-q", "--no-ff", "-m", "merge", docs)
  assert.equal((await r.run({ HEAD_SHA: docs })).status, 0)
})

test("a pushed commit is judged as it landed, against its parent", async (t) => {
  const r = repo(t)
  const readme = r.commit("README.md", "hi\n")
  assert.equal((await r.run({ PUSHED_SHA: readme })).status, 0)
  // Its pull request passed supply-chain; what landed holds an .npmrc nobody judged.
  const landed = r.commit(".npmrc", NPMRC)
  const blocked = await r.run({ PUSHED_SHA: landed, GITHUB_API_URL: await github(t, { sha: landed, conclusion: "success" }) })
  assert.equal(blocked.status, 1)
  assert.match(blocked.stdout, /`\.npmrc`/)
})

test("a pushed commit the maintainer merged past a failed supply-chain passes, and says so", async (t) => {
  const r = repo(t)
  const landed = r.commit(".npmrc", NPMRC)
  const passed = await r.run({ PUSHED_SHA: landed, GITHUB_API_URL: await github(t, { sha: landed, conclusion: "failure" }) })
  assert.equal(passed.status, 0)
  assert.match(passed.stdout, /merged #7 past supply-chain[^\n]*\n\n- `\.npmrc`/)
})

test("a pushed commit fails closed when GitHub can't say", async (t) => {
  const r = repo(t)
  const landed = r.commit(".npmrc", NPMRC)
  const failed = await r.run({ PUSHED_SHA: landed, GITHUB_API_URL: await github(t, { sha: landed, status: 503 }) })
  assert.equal(failed.status, 1)
  assert.match(failed.stderr, /couldn't tell whether the maintainer merged this past supply-chain/)
})

test("a push mode run refuses a checkout that isn't the pushed commit", async (t) => {
  const r = repo(t)
  r.commit("README.md", "hi\n")
  const wrong = await r.run({ PUSHED_SHA: "0".repeat(40) })
  assert.equal(wrong.status, 1)
  assert.match(wrong.stderr, /isn't the pushed commit/)
})
