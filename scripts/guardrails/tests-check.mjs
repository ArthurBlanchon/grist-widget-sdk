// ADR 0028, decision 3: the `tests` check, static. Compared with the base,
// a pull request may not:
//   - add a marker that skips or expects a test to fail (`.skip`, `.only`,
//     `.todo`, `.skipIf`, `.runIf`, `.fails`, `xit`, `fit`...) to a file;
//   - leave fewer test calls (`it(`, `test(`) in the test files it changes;
//   - leave a catalog widget it touches with an acceptance criterion
//     (**AC-n** in its SPEC.md) that no test names (`it("AC-n …")`, or
//     `it("AC-1, AC-3 …")`) and its spec doesn't say has none, with where
//     its proof is (`(no test: <why>; proof: <where>)`, ADR 0032).
// It reads the files as text and runs none of them. It can't see tests made
// in loops or by `it.each`, nor weaker assertions or criteria: those are the
// review's (decision 4). Node's built-ins only.

/** A test file: `*.test.*` or `*.spec.*`, or a script under a package's tests/. */
export const isTestFile = (path) =>
  /\.(test|spec)\.[cm]?[jt]sx?$/.test(path) || /^packages\/[^/]+\/tests\/.+\.[cm]?[jt]sx?$/.test(path)

const MARKERS = [/\.\s*(skip|only|todo|skipIf|runIf|fails)\b/g, /(?<![\w$.])(xit|xtest|xdescribe|fit|fdescribe)\s*\(/g]

/** How many skipping or failing markers a test file holds. */
export const markerCount = (text) => MARKERS.reduce((n, re) => n + [...(text ?? "").matchAll(re)].length, 0)

/** How many test calls a test file holds: `it(`, `test(`, with modifiers (`it.each(...)(`, `test.concurrent(`). */
export const testCount = (text) => [...(text ?? "").matchAll(/(?<![\w$.])(?:it|test)(?:\s*\.\s*\w+(?:\([^()]*\))?)*\s*\(/g)].length

/** The criteria ids (`**AC-1**`) a spec lists. */
export const criteria = (spec) => [...new Set([...(spec ?? "").matchAll(/\*\*(AC-\d+)\*\*/g)].map((m) => m[1]))]

/** A spec's criterion item: `- **AC-n** …`, to the next item, a blank line or a heading. */
const CRITERION_ITEM = /^[ \t]*(?:[-*+]|\d+[.)])[ \t]+\*\*(AC-\d+)\*\*([\s\S]*?)(?=\n[ \t]*\n|\n[ \t]*(?:[-*+]|\d+[.)])[ \t]|\n#{1,6}[ \t]|$(?![\s\S]))/gm

/** `(no test: <why>; proof: <where>)`, one level of parentheses allowed inside. */
const NO_TEST = /\(no test:(?:[^()]|\([^()]*\))*?\bproof:\s*(?:[^()\s]|\([^()]*\))(?:[^()]|\([^()]*\))*\)/i

/**
 * The criteria a spec says have no test, with where their proof is: `(no test: <why>; proof: <where>)`
 * in the criterion's own list item (ADR 0032). check-widgets reads it from here.
 */
export function untestedCriteria(spec) {
  const ids = new Set()
  for (const [, id, text] of (spec ?? "").matchAll(CRITERION_ITEM)) if (NO_TEST.test(text)) ids.add(id)
  return ids
}

/**
 * The AC-n ids the tests name, in calls that aren't skipped, left to do or expected to fail.
 * A test may name several at the start of its name: `it("AC-1, AC-3 …")`, `it("AC-1 and AC-3 …")`.
 */
export function namedCriteria(texts) {
  const ids = new Set()
  for (const text of texts) {
    for (const m of (text ?? "").matchAll(/(?<![\w$.])(?:it|test)((?:\s*\.\s*\w+(?:\([^()]*\))?)*)\s*\(\s*["'`]((?:AC-[a-z0-9]+\s*(?:,|and|&)\s*)*AC-[a-z0-9]+)\b/g)) {
      if (/\b(skip|todo|fails|skipIf|runIf)\b/.test(m[1])) continue
      for (const id of m[2].match(/AC-\d+\b/g) ?? []) ids.add(id)
    }
  }
  return ids
}

/**
 * `{ problems: [] }` for a pull request.
 * - `files`: `[{ status: "A" | "M" | "D", path }]`, what it changes;
 * - `read.base(path)`, `read.head(path)`: a file's text, or null;
 * - `headPaths`: every path at the head.
 */
export function testsCheck({ files, read, headPaths }) {
  const problems = []
  let before = 0
  let after = 0
  for (const { path } of files) {
    if (!isTestFile(path)) continue
    const a = read.base(path)
    const b = read.head(path)
    if (markerCount(b) > markerCount(a)) problems.push(`${path}: adds a test marker that skips, singles out or expects a failure`)
    before += testCount(a)
    after += testCount(b)
  }
  if (after < before) problems.push(`the changed test files hold ${after} test calls, the base ${before}`)

  const slugs = new Set()
  for (const { path } of files) {
    const m = /^widgets\/([a-z0-9][a-z0-9-]*)\//.exec(path)
    if (m) slugs.add(m[1])
  }
  for (const slug of [...slugs].sort()) {
    const spec = read.head(`widgets/${slug}/SPEC.md`)
    if (spec === null) continue
    const tests = headPaths.filter((p) => p.startsWith(`widgets/${slug}/src/`) && isTestFile(p)).map((p) => read.head(p))
    const named = namedCriteria(tests)
    const untested = untestedCriteria(spec)
    const missing = criteria(spec).filter((id) => !named.has(id) && !untested.has(id))
    if (missing.length) problems.push(`${slug}: no test names ${missing.join(", ")} (it("AC-n …")), nor does its spec say "(no test: <why>; proof: <where>)"`)
  }
  return { problems }
}
