// upgrade's report, as the bin prints it: the same printout with or without
// --json, and with --json one line that holds it (as `text`) with the data.
import { execFileSync, spawnSync } from "node:child_process"
import { appendFileSync, existsSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

const BIN = path.resolve(import.meta.dirname, "../bin/create-grist-widget.mjs")
// A CI runner has no git identity: without one the scaffold makes no first commit (and no dev).
const ENV = { ...process.env, CI: "1", GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.com", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.com" }
let root

/** A fresh scaffold on dev, with vite.config.ts changed and committed: upgrade has a file to rewrite. */
function widget(name) {
  const r = spawnSync(process.execPath, [BIN, name, "--yes", "--no-install"], { cwd: root, encoding: "utf8", env: ENV })
  if (r.status !== 0) throw new Error(r.stderr || r.stdout)
  const cwd = path.join(root, name)
  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8", env: ENV, stdio: ["ignore", "pipe", "pipe"] })
  git("switch", "--quiet", "dev")
  appendFileSync(path.join(cwd, "vite.config.ts"), "\n// a local edit\n")
  git("commit", "--quiet", "-am", "a local edit")
  return cwd
}
const upgrade = (cwd, ...args) => spawnSync(process.execPath, [BIN, "upgrade", ...args], { cwd, encoding: "utf8", env: ENV })

describe("upgrade --json", () => {
  beforeAll(() => {
    // The bin scaffolds from the embedded template, which `build` writes (not committed).
    if (!existsSync(path.resolve(import.meta.dirname, "../template"))) {
      execFileSync(process.execPath, [path.resolve(import.meta.dirname, "../scripts/build-template.mjs")], { stdio: "ignore" })
    }
    root = mkdtempSync(path.join(tmpdir(), "cgw-upgrade-json-"))
  }, 60_000)
  afterAll(() => rmSync(root, { recursive: true, force: true }))

  it("prints one line: the data, and the printout a plain run gives", () => {
    const plain = upgrade(widget("plain"))
    const json = upgrade(widget("json"), "--json")
    expect([plain.status, json.status]).toEqual([0, 0])
    const lines = json.stdout.trim().split("\n")
    expect(lines).toHaveLength(1)
    const r = JSON.parse(lines[0])
    expect(r).toMatchObject({ status: "upgraded", written: ["vite.config.ts"], sdkNamesLeft: [], tsconfigs: [], tsconfigsUnreadable: [] })
    expect(`${r.text}\n`).toBe(plain.stdout)
  }, 60_000)

  it("a refusal is a JSON line too, with the message on stderr", () => {
    const cwd = widget("refused")
    execFileSync("git", ["switch", "--quiet", "main"], { cwd, env: ENV })
    const r = upgrade(cwd, "--json")
    expect(r.status).toBe(1)
    expect(JSON.parse(r.stdout.trim())).toMatchObject({ status: "refused", reason: "on-main" })
    expect(r.stderr).toMatch(/run it on "dev"/)
  }, 60_000)
})
