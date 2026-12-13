import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { readdirSync, readFileSync } from "node:fs"
import { test } from "node:test"

const ROOT = new URL("../../", import.meta.url)
const DIRS = [".github/workflows/", "templates/grist-widget-template-vite/.github/workflows/"]

/**
 * Each step's `run:` script, as the runner hands it to bash: a block scalar
 * (`|`, `>`, with their chomping) dedented, or a one-line value. Built-ins
 * only, no YAML parser: the workflows use these forms and no other.
 */
export function runScripts(text) {
  const lines = text.split("\n")
  const out = []
  for (let i = 0; i < lines.length; i++) {
    const m = /^(\s*)(?:- )?run:\s*(.*)$/.exec(lines[i])
    if (!m) continue
    const value = m[2].trim()
    if (!/^[|>][+-]?$/.test(value)) {
      if (value) out.push({ line: i + 1, script: value })
      continue
    }
    const body = []
    let indent = null
    for (let j = i + 1; j < lines.length; j++) {
      const l = lines[j]
      if (l.trim() === "") { body.push(""); continue }
      const lead = /^\s*/.exec(l)[0].length
      if (indent === null) indent = lead
      if (lead < indent) break
      body.push(l.slice(indent))
    }
    const script = value.startsWith(">") ? body.join(" ") : body.join("\n")
    out.push({ line: i + 1, script })
  }
  return out
}

test("every workflow step's script parses in bash", () => {
  // A step that runs only on a release can't wait for the release to find a
  // quote out of place: 0.9.1's publish failed on an apostrophe in a comment
  // inside `node -e '…'`, in a job no pull request runs.
  let checked = 0
  for (const dir of DIRS) {
    const base = new URL(dir, ROOT)
    for (const file of readdirSync(base).filter((f) => /\.ya?ml$/.test(f))) {
      for (const { line, script } of runScripts(readFileSync(new URL(file, base), "utf8"))) {
        const r = spawnSync("bash", ["-n"], { input: script, encoding: "utf8" })
        assert.equal(r.status, 0, `${dir}${file}:${line}: ${r.stderr.trim()}`)
        checked++
      }
    }
  }
  assert.ok(checked > 50, `only ${checked} scripts found: has the parsing missed the workflows' form?`)
})

/**
 * The apostrophes inside each multi-line `node -e '…'` of a script, other than
 * the `'"'"'` escape: bash ends the JavaScript at the first one. An odd count
 * fails `bash -n`; an even one parses, and hands node a cut script and stray
 * arguments, so it is checked on its own.
 */
export function strayQuotes(script) {
  const out = []
  const lines = script.split("\n")
  for (let i = 0; i < lines.length; i++) {
    if (!/node -e '$/.test(lines[i])) continue
    for (let j = i + 1; j < lines.length && !/^\s*'/.test(lines[j]); j++) {
      if (lines[j].replaceAll(`'"'"'`, "").includes("'")) out.push(j - i)
    }
  }
  return out
}

test("no node -e block has an apostrophe bash would end it on", () => {
  for (const dir of DIRS) {
    const base = new URL(dir, ROOT)
    for (const file of readdirSync(base).filter((f) => /\.ya?ml$/.test(f))) {
      for (const { line, script } of runScripts(readFileSync(new URL(file, base), "utf8"))) {
        assert.deepEqual(strayQuotes(script), [], `${dir}${file}:${line}: an apostrophe inside node -e '…' (write it '"'"', or reword)`)
      }
    }
  }
  assert.deepEqual(strayQuotes(["node -e '", "  // the commit's and the tarball's", `  x("the tarball'"'"'s")`, "' a b"].join("\n")), [1])
})

test("runScripts reads block and one-line scripts", () => {
  const yaml = ["      - run: echo one", "      - name: x", "        run: |", "          a", "            b", "", "          c", "      - run: >-", "          d", "          e", "        env: {}"].join("\n")
  assert.deepEqual(runScripts(yaml).map((s) => s.script), ["echo one", "a\n  b\n\nc", "d e"])
})
