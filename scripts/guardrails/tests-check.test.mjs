import assert from "node:assert/strict"
import { test } from "node:test"

import { isTestFile, markerCount, namedCriteria, testCount, testsCheck } from "./tests-check.mjs"

test("test files, markers and calls are read from the text", () => {
  assert.ok(isTestFile("widgets/map/src/app/App.test.tsx"))
  assert.ok(isTestFile("packages/core/tests/hooks.ts"))
  assert.ok(!isTestFile("widgets/map/src/app/App.tsx"))
  assert.equal(testCount('it("a", () => {})\ntest.concurrent("b", f)\nit.each([1])("c", f)\nsplit("x")'), 3)
  assert.equal(markerCount('it.skip("a")\ndescribe.only("b")\nit.skipIf(x)("c")\nxit("d")\ntest.fails("e")\nit("f")'), 5)
  assert.deepEqual([...namedCriteria(['it("AC-1 a")', "it.skip('AC-2 b')", "test(`AC-3 c`)", 'it.only("AC-4 d")', 'it.skipIf(ci)("AC-5 e")'])], ["AC-1", "AC-3", "AC-4"])
})

const SPEC = "- **AC-1** one\n- **AC-2** two\n"
const BASE = { "widgets/map/SPEC.md": SPEC, "widgets/map/src/App.test.tsx": 'it("AC-1 a")\nit("AC-2 b")\nit("other")\n' }

function check(head) {
  const files = Object.entries(head).map(([path, text]) => ({ status: text === null ? "D" : path in BASE ? "M" : "A", path }))
  const read = { base: (p) => BASE[p] ?? null, head: (p) => (p in head ? head[p] : (BASE[p] ?? null)) }
  const headPaths = [...new Set([...Object.keys(BASE), ...Object.keys(head)])].filter((p) => read.head(p) !== null)
  return testsCheck({ files, read, headPaths }).problems
}

test("the same tests, more tests, or tests moved between files pass", () => {
  assert.deepEqual(check({ "widgets/map/src/App.test.tsx": `${BASE["widgets/map/src/App.test.tsx"]}it("new")\n` }), [])
  assert.deepEqual(
    check({ "widgets/map/src/App.test.tsx": 'it("AC-1 a")\nit("AC-2 b")\n', "widgets/map/src/Other.test.tsx": 'it("other")\n' }),
    [],
  )
})

test("a marker added, fewer tests, or a criterion no test names is refused", () => {
  assert.match(check({ "widgets/map/src/App.test.tsx": 'it("AC-1 a")\nit.skip("AC-2 b")\nit("other")\n' }).join(), /adds a test marker/)
  assert.match(check({ "widgets/map/src/App.test.tsx": 'it("AC-1 a")\nit("AC-2 b")\n' }).join(), /2 test calls, the base 3/)
  assert.match(check({ "widgets/map/src/App.test.tsx": null }).join(), /0 test calls, the base 3/)
  assert.match(check({ "widgets/map/SPEC.md": `${SPEC}- **AC-3** three\n` }).join(), /map: no test names AC-3/)
})
