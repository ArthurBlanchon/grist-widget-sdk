import assert from "node:assert/strict"
import { test } from "node:test"

import { parseNameStatus, registryUrl } from "./run.mjs"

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
