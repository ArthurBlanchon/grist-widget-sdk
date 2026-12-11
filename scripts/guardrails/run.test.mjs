import assert from "node:assert/strict"
import { test } from "node:test"

import {
  checkRun,
  codeownersOf,
  codeownersPattern,
  codeownersProblems,
  codeownersRules,
  mergedTip,
  parseRawDiff,
  registryUrl,
  rulesetProblems,
  SENTINELS,
  testsResult,
  withCodeowners,
} from "./run.mjs"

test("git's -z raw diff, a path with spaces or newlines kept whole, with its mode", () => {
  const z = (a, b, st) => `:${a} ${b} ${"1".repeat(40)} ${"2".repeat(40)} ${st}`
  assert.deepEqual(parseRawDiff(`${z("100644", "100644", "M")}\0a b.md\0${z("000000", "120000", "A")}\0x\ny\0${z("100644", "000000", "D")}\0z\0`), [
    { status: "M", path: "a b.md", mode: "100644" },
    { status: "A", path: "x\ny", mode: "120000" },
    { status: "D", path: "z", mode: "000000" },
  ])
  assert.deepEqual(parseRawDiff(""), [])
  assert.throws(() => parseRawDiff("M\0a\0"), /couldn't be read/)
})

test("a registry URL only for an npm package name", () => {
  assert.equal(registryUrl("react"), "https://registry.npmjs.org/react")
  assert.equal(registryUrl("@types/node"), "https://registry.npmjs.org/@types%2fnode")
  for (const bad of ["../x", "a/b/c", "@s/../x", "React", "x?y", "x#y", "", "@/x"]) assert.throws(() => registryUrl(bad), /not an npm package name/, bad)
})

test("a run checks only its own head commit, of a pull request into the default branch", () => {
  const sha = "a".repeat(40)
  const pr = (head = sha, base = "main") => ({ head: { sha: head }, base: { ref: base } })
  const run = { headSha: sha, baseRef: "main", defaultBranch: "main" }
  assert.doesNotThrow(() => checkRun(pr(), run))
  assert.throws(() => checkRun(pr("b".repeat(40)), run), /head is now/)
  assert.throws(() => checkRun(pr(sha, "evil"), { ...run, baseRef: "evil" }), /only for a pull request into main/)
  assert.throws(() => checkRun(pr(sha, "evil"), run), /only for a pull request into main/)
  assert.throws(() => checkRun(pr(), { ...run, defaultBranch: "" }), /only for a pull request into/)
  assert.throws(() => checkRun(pr(), { ...run, headSha: "" }), /no head commit/)
})

test("a run reads the merge commit of its own head into main's tip, nothing else", () => {
  const [merge, tip, head] = ["a", "b", "d"].map((c) => c.repeat(40))
  const other = "c".repeat(40)
  assert.equal(mergedTip(`${merge} ${tip} ${head}\n`, head), tip)
  // The head checked out itself (one parent), a merge of another head, or
  // an octopus: no result.
  assert.throws(() => mergedTip(`${head} ${tip}\n`, head), /isn't the merge commit/)
  assert.throws(() => mergedTip(`${merge} ${tip} ${other}\n`, head), /isn't the merge commit/)
  assert.throws(() => mergedTip(`${merge} ${tip} ${head} ${other}\n`, head), /isn't the merge commit/)
  assert.throws(() => mergedTip(`${merge} x ${head}\n`, head), /isn't the merge commit/)
})

test("fewer tests are a warning (ADR 0031, decision 3)", () => {
  assert.equal(testsResult([]).conclusion, "success")
  const warned = testsResult(["x.test.ts: 2 fewer test calls\n"])
  assert.equal(warned.conclusion, "neutral")
  assert.match(warned.title, /^Warning: fewer or skipped tests/)
  assert.match(warned.summary, /x\.test\.ts: 2 fewer test calls/)
  assert.doesNotMatch(warned.summary, /\n$/)
})

test("CODEOWNERS patterns match as GitHub reads them, the last match winning", () => {
  const matches = (pattern, path) => codeownersPattern(pattern).test(path)
  assert.ok(matches("*", "a/b/c.ts") && matches("*", "x"))
  assert.ok(matches("/docs/", "docs/a/b.md") && !matches("/docs/", "x/docs/a.md") && !matches("/docs/", "docs"))
  // A trailing / alone doesn't anchor it; one inside does.
  assert.ok(matches("docs/", "x/docs/a.md") && !matches("a/docs/", "x/a/docs/y.md"))
  assert.ok(matches(".github/", "a/b/.github/x.yml") && matches(".github/", ".github/x.yml"))
  assert.ok(matches("AGENTS.md", "AGENTS.md") && matches("AGENTS.md", "a/b/AGENTS.md") && !matches("AGENTS.md", "a/xAGENTS.md"))
  assert.ok(matches("/TODO.md", "TODO.md") && !matches("/TODO.md", "a/TODO.md"))
  assert.ok(matches("/widgets/*/src/", "widgets/map/src/a/b.tsx") && !matches("/widgets/*/src/", "widgets/a/b/src/x.ts"))
  assert.ok(matches("/widgets/_shared/csp.*", "widgets/_shared/csp.ts") && !matches("/widgets/_shared/csp.*", "widgets/_shared/cspx.ts"))
  // A wildcard in the last name matches that level only, as GitHub documents
  // (`docs/*` owns docs/getting-started.md, not docs/build-app/troubleshooting.md).
  assert.ok(matches("docs/*", "docs/getting-started.md") && !matches("docs/*", "docs/build-app/troubleshooting.md"))
  assert.ok(matches("/widgets/_shared/plugin-api*", "widgets/_shared/plugin-api.mjs"))
  assert.ok(!matches("/widgets/_shared/plugin-api*", "widgets/_shared/plugin-api/grist-plugin-api.js"))
  assert.ok(matches("/widgets/_shared/plugin-api/", "widgets/_shared/plugin-api/grist-plugin-api.js"))
  assert.ok(matches("*.js", "a/b/c.js") && !matches("*.js", "a/b.js/c.ts"))
  assert.ok(matches("**/logs", "a/b/logs/x.txt") && matches("/a/**", "a/b/c.ts"))
  assert.ok(matches("/a/**/b.ts", "a/b.ts") && matches("/a/**/b.ts", "a/x/y/b.ts"))
  assert.ok(matches("/a.b", "a.b") && !matches("/a.b", "axb"), "a dot is a dot")
  const rules = codeownersRules("* @me\n/docs/\n/docs/decisions/ @me # a comment\n")
  assert.deepEqual(codeownersOf(rules, "src/x.ts"), ["@me"])
  assert.deepEqual(codeownersOf(rules, "docs/x.md"), [])
  assert.deepEqual(codeownersOf(rules, "docs/decisions/x.md"), ["@me"])
  assert.deepEqual(codeownersOf(codeownersRules(""), "x"), [])
})

test("CODEOWNERS must give the paths that always block to the maintainer alone, with no error from GitHub", () => {
  const good = "# comment\n* @me\n/docs/\n"
  assert.deepEqual(codeownersProblems(good, "me"), [])
  assert.deepEqual(codeownersProblems(".npmrc @me\n.pnpmfile.* @me\n/.githooks/ @me\n", "me"), [])
  assert.deepEqual(codeownersProblems(null, "me"), [".github/CODEOWNERS isn't on the base branch"])
  // A path with no rule, or a rule that takes the owner away, lifts the review.
  assert.deepEqual(codeownersProblems("/.githooks/ @me\n.pnpmfile.* @me\n", "me"), [".npmrc isn't the maintainer's", "widgets/map/.npmrc isn't the maintainer's"])
  // `/.npmrc` reaches the root's only.
  assert.deepEqual(codeownersProblems("/.npmrc @me\n.pnpmfile.* @me\n/.githooks/ @me\n", "me"), ["widgets/map/.npmrc isn't the maintainer's"])
  // `.githooks/*` doesn't reach what is under a folder there; a later rule takes it away.
  assert.deepEqual(codeownersProblems(`${good}/.githooks/\n`, "me"), [".githooks/pre-push isn't the maintainer's", ".githooks/new isn't the maintainer's"])
  // Another owner shares it, wherever the rule.
  assert.deepEqual(codeownersProblems(`${good}/catalog/ @other\n`, "me"), ["line 4, /catalog/, names another owner than the maintainer"])
  assert.deepEqual(codeownersProblems("* @me @other\n", "me"), [
    "line 1, *, names another owner than the maintainer",
    ...SENTINELS.map((p) => `${p} isn't the maintainer's`),
  ])
  assert.deepEqual(codeownersProblems(good, "renamed"), ["line 2, *, names another owner than the maintainer", ...SENTINELS.map((p) => `${p} isn't the maintainer's`)])
  assert.deepEqual(codeownersProblems(good, "me", [{ line: 2, kind: "Unknown owner" }]), ["GitHub reports an error in .github/CODEOWNERS, line 2: Unknown owner"])
})

test("once main requires the checks, it must require the code owner's review, a push dismissing it", () => {
  const checks = (...names) => ({ type: "required_status_checks", parameters: { required_status_checks: names.map((context) => ({ context, integration_id: 15368 })) } })
  const anySource = (...names) => ({ type: "required_status_checks", parameters: { required_status_checks: names.map((context) => ({ context })) } })
  const review = (owner, dismiss) => ({ type: "pull_request", parameters: { require_code_owner_review: owner, dismiss_stale_reviews_on_push: dismiss } })
  const problem = ["main's rules require the checks but not the code owner's review, with a push dismissing it"]
  // Today's rules: the checks aren't required, so they decide nothing yet.
  assert.deepEqual(rulesetProblems([{ type: "deletion" }, review(false, false), checks("gate")]), [])
  assert.deepEqual(rulesetProblems([review(true, true), checks("gate", "guardrails-main", "tests-main")]), [])
  // A partial setup, or a later edit, fails closed.
  assert.deepEqual(rulesetProblems([review(false, false), checks("gate", "guardrails-main", "tests-main")]), problem)
  assert.deepEqual(rulesetProblems([review(true, false), checks("guardrails-main")]), problem)
  assert.deepEqual(rulesetProblems([review(false, true), checks("tests-main")]), problem)
  assert.deepEqual(rulesetProblems([checks("guardrails-main")]), problem)
  // A check taken from any source could be a commit status anyone may post.
  assert.deepEqual(rulesetProblems([review(true, true), anySource("guardrails-main"), checks("tests-main")]), [
    "main's rules take guardrails-main from any source, not GitHub Actions alone",
  ])
  assert.deepEqual(rulesetProblems([review(true, true), anySource("gate")]), [])
})

test("with CODEOWNERS not in force, a warning, and no failure turns green", () => {
  const delivery = { conclusion: "success", title: "No warning", summary: "ok" }
  const broken = [".npmrc isn't the maintainer's"]
  assert.deepEqual(withCodeowners(delivery, []), delivery)
  const warned = withCodeowners(delivery, broken)
  assert.equal(warned.conclusion, "neutral")
  assert.match(warned.summary, /\.npmrc isn't the maintainer's[\s\S]*ok$/)
  assert.equal(withCodeowners({ conclusion: "neutral", title: "2 warnings", summary: "" }, broken).conclusion, "neutral")
  for (const title of ["Blocked: weakens an install's defences", "The check couldn't run"]) {
    const kept = withCodeowners({ conclusion: "failure", title, summary: "" }, broken)
    assert.deepEqual([kept.conclusion, kept.title], ["failure", title])
  }
})
