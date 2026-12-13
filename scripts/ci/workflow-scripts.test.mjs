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

/**
 * Each job's checkouts (`actions/checkout`): where each one goes (`path:`),
 * the paths a sparse one holds (null for a full one) and whether in cone
 * mode, read from its own `with:` block; and the scripts the job's steps run
 * with `node <file>`. Line-based, as `runScripts`: the workflows' own forms.
 */
export function sparseJobs(text) {
  const lines = text.split("\n")
  const start = lines.findIndex((l) => /^jobs:\s*$/.test(l))
  if (start < 0) return []
  const bounds = []
  for (let i = start + 1; i < lines.length; i++) if (/^ {2}[\w-]+:\s*$/.test(lines[i])) bounds.push(i)
  return bounds.flatMap((from, k) => {
    const body = lines.slice(from, bounds[k + 1] ?? lines.length)
    const indent = (l) => /^\s*/.exec(l)[0].length
    const checkouts = []
    for (let i = 0; i < body.length; i++) {
      if (!/uses:\s*actions\/checkout@/.test(body[i])) continue
      const step = indent(body[i])
      const co = { dir: "", paths: null, cone: true }
      const w = body.findIndex((l, n) => n > i && /^\s*with:\s*$/.test(l))
      const next = body.findIndex((l, n) => n > i && /^\s*- /.test(l) && indent(l) <= step)
      if (w > 0 && (next < 0 || w < next)) {
        const inner = indent(body[w])
        for (let n = w + 1; n < body.length && (body[n].trim() === "" || indent(body[n]) > inner); n++) {
          const l = body[n]
          const p = /^\s*path:\s*(\S+)\s*$/.exec(l)
          if (p && indent(l) === inner + 2) co.dir = p[1].replace(/\/$/, "")
          if (/^\s*sparse-checkout-cone-mode:\s*false\s*$/.test(l)) co.cone = false
          const m = /^\s*sparse-checkout:\s*(.*)$/.exec(l)
          if (!m) continue
          co.paths = []
          if (m[1] && m[1] !== "|") { co.paths.push(m[1].trim()); continue }
          for (let q = n + 1; q < body.length && (body[q].trim() === "" || indent(body[q]) > indent(l)); q++) {
            if (body[q].trim()) co.paths.push(body[q].trim())
          }
        }
      }
      checkouts.push(co)
    }
    if (!checkouts.some((c) => c.paths)) return []
    const scripts = runScripts(body.join("\n")).flatMap(({ script }) =>
      [...script.matchAll(/\bnode\s+(?:--\S+\s+)*([\w./-]+\.m?js)\b/g)].map((m) => m[1].replace(/^\.\//, "")),
    )
    // Each script with the checkout it lives in: the deepest folder that holds it.
    const runs = scripts.flatMap((s) => {
      const co = checkouts
        .filter((c) => !c.dir || s.startsWith(`${c.dir}/`))
        .sort((a, b) => b.dir.length - a.dir.length)[0]
      return co?.paths ? [{ script: co.dir ? s.slice(co.dir.length + 1) : s, checkout: co }] : []
    })
    return [{ name: /^ {2}([\w-]+):/.exec(body[0])[1], runs }]
  })
}

/** Whether a sparse checkout holds a file: a path it lists (a leading `/` anchors a non-cone one at the root), or under one; in cone mode also a file at the root or directly in a listed folder's parents. */
export function holds({ paths, cone }, file) {
  const dirs = paths.map((p) => (cone ? p : p.replace(/^\//, "")).replace(/\/$/, ""))
  if (dirs.some((p) => file === p || file.startsWith(`${p}/`))) return true
  if (!cone) return false
  const parent = file.includes("/") ? file.slice(0, file.lastIndexOf("/")) : ""
  return parent === "" || dirs.some((p) => p === parent || p.startsWith(`${parent}/`))
}

/** A module's relative imports, followed: every file `node <file>` loads from the repository. */
function importClosure(file) {
  const seen = new Set()
  const walk = (rel) => {
    if (seen.has(rel)) return
    seen.add(rel)
    let text
    try {
      text = readFileSync(new URL(rel, ROOT), "utf8")
    } catch {
      return
    }
    for (const m of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)["'](\.{1,2}\/[^"']+)["']/g)) {
      walk(new URL(m[1], new URL(rel, ROOT)).pathname.slice(new URL(ROOT).pathname.length))
    }
  }
  walk(file)
  return [...seen]
}

test("a sparse checkout holds every module its node scripts import", () => {
  // The Labels workflow checked out scripts/widgets but not scripts/guardrails,
  // which check-widgets.mjs came to import: it failed on main for two days,
  // in a job no pull request runs.
  let checked = 0
  for (const file of readdirSync(new URL(DIRS[0], ROOT)).filter((f) => /\.ya?ml$/.test(f))) {
    for (const job of sparseJobs(readFileSync(new URL(DIRS[0] + file, ROOT), "utf8"))) {
      for (const { script, checkout } of job.runs) {
        for (const loaded of importClosure(script)) {
          assert.ok(holds(checkout, loaded), `${file}, job ${job.name}: ${script} loads ${loaded}, which its sparse checkout leaves out`)
          checked++
        }
      }
    }
  }
  assert.ok(checked >= 4, `only ${checked} modules checked: has the parsing missed the workflows' form?`)
})
