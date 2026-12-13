import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { withReact18Overrides, withReact18Types } from "./use-react-18.mjs"

test("every React override in the real pnpm-workspace.yaml moves to 18", () => {
  const out = withReact18Overrides(readFileSync("pnpm-workspace.yaml", "utf8"))
  assert.match(out, /^ {2}react: \^18\.3\.1$/m)
  assert.match(out, /^ {2}react-dom: \^18\.3\.1$/m)
  // The overrides, not the catalog's entries of the same names, which come first in the file.
  const overrides = /^overrides:\n((?: .*\n|#.*\n|\n)*)/m.exec(out)[1]
  assert.match(overrides, /^ {2}'@types\/react': \^18\.3\.12$/m)
  assert.match(overrides, /^ {2}'@types\/react-dom': \^18\.3\.1$/m)
  assert.doesNotMatch(out, /^ {2}react(-dom)?: \^19/m)
})

test("a missing override is an error, not a silent React 19 run", () => {
  assert.throws(() => withReact18Overrides("overrides:\n  zod: ^4\n"), /no override for react/)
})

test("packages/core's React types move to 18", () => {
  const pkg = withReact18Types(JSON.parse(readFileSync("packages/core/package.json", "utf8")))
  assert.equal(pkg.devDependencies["@types/react"], "^18.3.12")
  assert.equal(pkg.devDependencies["@types/react-dom"], "^18.3.1")
})

test("React's types: the overrides, the catalog and the packages declaring them name one range", () => {
  // A bump of one of them never reaches the lockfile while an override pins the old range (#182).
  const yaml = readFileSync("pnpm-workspace.yaml", "utf8")
  const section = (key) => new RegExp(`^${key}:\\n((?: .*\\n|#.*\\n|\\n)*)`, "m").exec(yaml)?.[1] ?? ""
  for (const name of ["@types/react", "@types/react-dom"]) {
    const entry = (text) => new RegExp(`^ {2}'${name.replace("/", "\\/")}': (.+)$`, "m").exec(text)?.[1]
    const ranges = {
      catalog: entry(section("catalog")),
      overrides: entry(section("overrides")),
      ...Object.fromEntries(
        ["packages/core", "apps/www", "templates/grist-widget-template-vite"].map((dir) => [
          dir,
          JSON.parse(readFileSync(`${dir}/package.json`, "utf8")).devDependencies?.[name],
        ])
      ),
    }
    assert.ok(ranges.catalog, `pnpm-workspace.yaml's catalog has no ${name}`)
    for (const [where, range] of Object.entries(ranges)) assert.equal(range, ranges.catalog, `${name} in ${where}`)
  }
})
