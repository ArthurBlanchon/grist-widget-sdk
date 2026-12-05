import assert from "node:assert/strict"
import { test } from "node:test"

import { parseLabels } from "./labels-sync.mjs"
import { allLabels } from "./labels.mjs"

test("the catalog's labels pass the writer's checks", () => {
  assert.deepEqual(parseLabels(JSON.stringify(allLabels())), allLabels())
})

test("the writer refuses anything but plain labels", () => {
  const ok = { name: "widget:map", color: "bfd4f2", description: "The Map widget" }
  assert.throws(() => parseLabels("{}"), /list/)
  assert.throws(() => parseLabels("[]"), /list/)
  assert.throws(() => parseLabels(JSON.stringify([{ ...ok, extra: 1 }])), /exactly/)
  assert.throws(() => parseLabels(JSON.stringify([{ ...ok, name: "--force" }])), /name/)
  assert.throws(() => parseLabels(JSON.stringify([{ ...ok, name: "a".repeat(51) }])), /name/)
  assert.throws(() => parseLabels(JSON.stringify([{ ...ok, color: "red" }])), /color/)
  assert.throws(() => parseLabels(JSON.stringify([{ ...ok, description: "a\nb" }])), /description/)
  assert.throws(() => parseLabels(JSON.stringify([{ ...ok, description: "a".repeat(101) }])), /description/)
  assert.throws(() => parseLabels(JSON.stringify([ok, ok])), /twice/)
})
