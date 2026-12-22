import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { describe, expect, it } from "vitest"

import { columnProblems, columnsTableProblems, criteriaProblems, identityProblems, runSpec, specStaticProblems, standardProblems } from "../src/spec.mjs"

const SPEC = `---
title: Probe
access: read table
---

# Probe

## Columns

| Column | Type | Required | Use |
| --- | --- | --- | --- |
| Title | Text | yes | The row's name |
| Values | Numeric, several columns | no | What is summed |

## Acceptance criteria

- **AC-1** Given a row, its title is shown.
- **AC-2** Given no row, the widget says so.
- **AC-3** The colours hold in dark mode (no test: needs a browser; proof: the real-Grist check).
`

const TESTS = `it("AC-1 shows the title", () => {})\nit.skip("AC-2 says there is no row", () => {})`

function widget(files) {
  const dir = mkdtempSync(join(tmpdir(), "spec-"))
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), text)
  }
  return dir
}

describe("a widget's SPEC.md against its tests", () => {
  it("wants a test named for each criterion; a skipped one doesn't count, a stated proof does", () => {
    expect(criteriaProblems(SPEC, TESTS)).toEqual([expect.stringMatching(/^AC-2: no test names it/)])
    expect(criteriaProblems(SPEC, `${TESTS}\nit("AC-2 says there is no row", () => {})`)).toEqual([])
    // Vitest's other name for it(): test("AC-2 …"), and test.skip() counts no more than it.skip().
    expect(criteriaProblems(SPEC, `${TESTS}\ntest("AC-2 says there is no row", () => {})`)).toEqual([])
    expect(criteriaProblems(SPEC, `${TESTS}\ntest.skip("AC-2 says there is no row", () => {})`)).toEqual([expect.stringMatching(/^AC-2: no test names it/)])
    expect(criteriaProblems(SPEC, `${TESTS}\ncontest("AC-2 says there is no row")`)).toEqual([expect.stringMatching(/^AC-2: no test names it/)])
    expect(criteriaProblems("# Empty", "")).toEqual(["SPEC.md: no acceptance criteria (**AC-1** …)"])
  })

  it("holds a widget to the standard criteria it lists, and to none it doesn't", () => {
    const listed = `${SPEC}\n## Standard criteria\n\n- **AC-volume** Given 5,000 rows, at most 3,000 DOM nodes.\n`
    expect(standardProblems(SPEC, "")).toEqual([])
    expect(standardProblems(listed, "")).toEqual(['AC-volume: no test names it (it("AC-volume …"))'])
    expect(standardProblems(listed, 'it("AC-volume renders", () => {})')).toEqual([expect.stringMatching(/doesn't call expectVolume\(\)/)])
    expect(standardProblems(listed, 'it("AC-volume renders", () => expectVolume(<App />, widget, demo))')).toEqual([])
    expect(standardProblems(`${SPEC}\n## Standard criteria\n\n- **AC-fast** It is fast.\n`, "")).toEqual([expect.stringMatching(/^SPEC\.md: AC-fast isn't a standard criterion/)])
  })

  it("requires the section and its four criteria only when asked to (the catalog)", () => {
    expect(standardProblems(SPEC, "", { required: true })).toEqual(["SPEC.md: no Standard criteria section"])
    const one = `${SPEC}\n## Standard criteria\n\n- **AC-volume** …\n`
    expect(standardProblems(one, 'it("AC-volume", () => expectVolume())', { required: true })).toEqual([
      "SPEC.md: the Standard criteria section lacks AC-keyboard, AC-narrow, AC-readonly",
    ])
  })
})

describe("a widget's SPEC.md against its declaration", () => {
  const options = {
    requiredAccess: "read table",
    columns: [
      { name: "Title", type: "Text" },
      { name: "Values", type: "Numeric", optional: true, allowMultiple: true },
    ],
  }

  it("agrees on the columns both ways: name, types, required, several", () => {
    expect(columnProblems(options, SPEC)).toEqual([])
    expect(
      columnProblems({ columns: [{ name: "Title", type: "Text", optional: true }, { name: "Values", type: "Int", optional: true, allowMultiple: true }, "Extra"] }, SPEC),
    ).toEqual([
      "column Title: the spec says required, the declaration optional",
      "column Values: the spec says Numeric, the declaration Int",
      "column Extra: declared but not in the spec's Columns table",
    ])
    expect(columnProblems({ columns: [{ name: "Title", type: "Text" }] }, SPEC)).toEqual(["column Values: in the spec's Columns table but not declared"])
  })

  it("reads a reference to a table, or a DateTime with its zone, as its Grist type, however the spec writes it", () => {
    const typed = { columns: [{ name: "Owner", type: "Ref:People" }, { name: "At", type: "DateTime:UTC", optional: true }] }
    const table = (owner, at) => `## Columns\n\n| Column | Type | Required | Use |\n| --- | --- | --- | --- |\n| Owner | ${owner} | yes | Who |\n| At | ${at} | no | When |\n`
    expect(columnProblems(typed, table("Ref", "DateTime"))).toEqual([])
    expect(columnProblems(typed, table("Ref:People", "DateTime:UTC"))).toEqual([])
    expect(columnsTableProblems(table("Ref:People", "DateTime:UTC"))).toEqual([])
    expect(columnProblems(typed, table("RefList", "DateTime"))).toEqual(["column Owner: the spec says RefList, the declaration Ref"])
  })

  it("agrees on the access asked and the title", () => {
    const data = { title: "Probe", access: "read table" }
    expect(identityProblems({ options, metadata: { title: "Probe" }, data })).toEqual([])
    // A quoted title is the same title, as YAML reads it.
    const quoted = specStaticProblems(widget({ "SPEC.md": SPEC.replace("title: Probe", 'title: "Probe"'), "src/a.test.ts": `${TESTS}\nit("AC-2 x", () => {})` }))
    expect(quoted.spec.data).toEqual(data)
    expect(identityProblems({ options: { requiredAccess: "full" }, metadata: { title: "Other" }, data })).toEqual([
      'access: the spec says "read table", the declaration "full"',
      'title: the spec says "Probe", the declaration "Other"',
    ])
  })
})

describe("create-grist-widget spec", () => {
  it("reads the spec and the tests from the widget's folder", () => {
    const dir = widget({ "SPEC.md": SPEC, "src/app/App.test.tsx": TESTS })
    const { problems, spec } = specStaticProblems(dir)
    expect(problems).toEqual([expect.stringMatching(/^AC-2: no test names it/)])
    expect(spec.data).toEqual({ title: "Probe", access: "read table" })
  })

  it("reads a spec saved on Windows: a byte order mark, CRLF line ends", () => {
    const dir = widget({ "SPEC.md": `\uFEFF${SPEC.replace(/\n/g, "\r\n")}`, "src/app/App.test.tsx": TESTS.replace(/\n/g, "\r\n") })
    const { problems, spec } = specStaticProblems(dir)
    expect(problems).toEqual([expect.stringMatching(/^AC-2: no test names it/)])
    expect(spec.data).toEqual({ title: "Probe", access: "read table" })
    expect(columnProblems({ columns: [{ name: "Title", type: "Text" }, { name: "Values", type: "Numeric", optional: true, allowMultiple: true }] }, spec.body)).toEqual([])
  })

  it("says what to write when the spec, its front matter or its access is missing", () => {
    expect(specStaticProblems(widget({})).problems).toEqual([expect.stringMatching(/^SPEC\.md is missing/)])
    expect(specStaticProblems(widget({ "SPEC.md": "# Probe\n" })).problems).toEqual([expect.stringMatching(/^SPEC\.md: no front matter/)])
    const noAccess = specStaticProblems(widget({ "SPEC.md": SPEC.replace("access: read table\n", ""), "src/a.test.ts": `${TESTS}\nit("AC-2 x", () => {})` }))
    expect(noAccess.problems).toEqual(["SPEC.md: access must be one of none, read table, full"])
  })

  it("exits 1 and lists the problems, 2 on an option it doesn't know", async () => {
    const lines = []
    const out = { log: (l) => lines.push(l), error: (l) => lines.push(l) }
    expect(await runSpec([widget({})], out)).toBe(1)
    expect(lines.join("\n")).toMatch(/✗ SPEC\.md and the widget disagree\n {2}- SPEC\.md is missing/)
    expect(await runSpec(["--fix"], out)).toBe(2)
  })
})
