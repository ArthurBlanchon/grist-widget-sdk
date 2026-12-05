import assert from "node:assert/strict"
import { test } from "node:test"

import { parseNameStatus } from "./run.mjs"

test("git's -z name-status, a path with spaces or newlines kept whole", () => {
  assert.deepEqual(parseNameStatus("M\0a b.md\0A\0x\ny\0D\0z\0"), [
    { status: "M", path: "a b.md" },
    { status: "A", path: "x\ny" },
    { status: "D", path: "z" },
  ])
})
