import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import { projectFunctions, routingFiles } from "./routing.mjs"

function tree(files) {
  const dir = mkdtempSync(join(tmpdir(), "routing-"))
  for (const file of files) {
    mkdirSync(join(dir, file, ".."), { recursive: true })
    writeFileSync(join(dir, file), "")
  }
  return dir
}

test("a built tree with no routing file passes", () => {
  const dir = tree(["index.html", "docs/sdk/api/functions/use-grist/index.html", "widgets/map/1.0.0/index.html"])
  assert.deepEqual(routingFiles(dir), [])
  rmSync(dir, { recursive: true })
})

test("each routing file is found, at the root or deeper", () => {
  const dir = tree(["_headers", "_redirects", "_routes.json", "docs/_worker.js", "widgets/map/1.0.0/_redirects", "functions/api.js"])
  assert.deepEqual(routingFiles(dir), ["_headers", "_redirects", "_routes.json", "docs/_worker.js", "functions", "widgets/map/1.0.0/_redirects"])
  rmSync(dir, { recursive: true })
})

test("a _worker.js directory counts, its content is not listed", () => {
  const dir = tree(["_worker.js/index.js"])
  assert.deepEqual(routingFiles(dir), ["_worker.js"])
  rmSync(dir, { recursive: true })
})

test("a functions/ directory at the project's root is found", () => {
  const dir = tree(["functions/[[path]].js"])
  assert.deepEqual(projectFunctions(dir), ["functions"])
  assert.deepEqual(projectFunctions(join(dir, "functions")), [])
  rmSync(dir, { recursive: true })
})

test("a missing directory has none", () => {
  assert.deepEqual(routingFiles(join(tmpdir(), "no-such-routing-dir")), [])
})
