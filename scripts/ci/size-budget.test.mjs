import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import { jsGzipBytes } from "./size-budget.mjs"

test("counts every .js file under the directory, gzipped, and nothing else", () => {
  const dir = mkdtempSync(join(tmpdir(), "size-"))
  mkdirSync(join(dir, "assets"))
  writeFileSync(join(dir, "assets", "a.js"), "x".repeat(10_000))
  writeFileSync(join(dir, "assets", "b.css"), "y".repeat(10_000))
  const one = jsGzipBytes(dir)
  assert.ok(one > 0 && one < 200)
  writeFileSync(join(dir, "c.js"), "z".repeat(10_000))
  assert.ok(jsGzipBytes(dir) > one)
})

test("the budget is the widget's own JavaScript: the plugin API the build ships is left out", () => {
  // The template's build ships it (about 155 KB): counted, `size` fails on main, where alone it runs.
  const script = new URL("./size-budget.mjs", import.meta.url).pathname
  const big = randomBytes(200_000).toString("hex")
  const dir = mkdtempSync(join(tmpdir(), "size-"))
  mkdirSync(join(dir, "assets"))
  writeFileSync(join(dir, "assets", "index.js"), "x".repeat(10_000))
  writeFileSync(join(dir, "grist-plugin-api-0.1.6.js"), big)
  assert.equal(spawnSync("node", [script, dir]).status, 0)
  // The same weight in the widget's own code is over.
  writeFileSync(join(dir, "assets", "vendor.js"), big)
  assert.equal(spawnSync("node", [script, dir]).status, 1)
})
