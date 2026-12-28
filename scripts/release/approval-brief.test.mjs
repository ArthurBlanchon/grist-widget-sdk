// The approval brief the maintainer reads before approving a release
// (scripts/release/approval-brief.mjs): its comparisons, and what it puts
// first, from plain inputs. Its reads of git, GitHub and npm go through `io`.

import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { test } from "node:test"
import { gzipSync } from "node:zlib"

import {
  bumpLabel,
  declarationChanges,
  dependencyChanges,
  gatherMoved,
  gatherOrigin,
  gatherSupplyChainReds,
  gatherSite,
  gatherWidgets,
  npmBrief,
  originSection,
  pagePolicy,
  policyChanges,
  previousVersion,
  tarballStats,
  widgetsBrief,
} from "./approval-brief.mjs"

const SHA = "0123456789abcdef0123456789abcdef01234567"

test("versions: the bump, and the version replaced", () => {
  assert.equal(bumpLabel("0.9.1", "0.10.0"), "minor (0.x: may break)")
  assert.equal(bumpLabel("1.2.0", "1.3.0"), "minor")
  assert.equal(bumpLabel("0.15.0", "0.15.1"), "patch")
  assert.equal(bumpLabel("0.4.2", "1.0.0"), "major")
  assert.equal(bumpLabel(null, "0.1.0"), "first release")
  // The highest below, as numbers: 0.10.0 replaces 0.9.1, not 0.10.1.
  assert.equal(previousVersion(["0.9.1", "0.10.1", "0.2.0", "0.10.0"], "0.10.0"), "0.9.1")
  assert.equal(previousVersion([], "0.1.0"), null)
})

test("a published manifest's dependencies: added, removed, changed, in each field", () => {
  const before = { dependencies: { zod: "^4.1.0", left: "1.0.0" }, peerDependencies: { react: ">=18" } }
  const after = { dependencies: { zod: "^4.6.7", added: "^2.0.0" }, peerDependencies: { react: ">=18" }, optionalDependencies: { fsevents: "^2" } }
  assert.deepEqual(dependencyChanges(before, after), [
    { field: "dependencies", name: "added", from: null, to: "^2.0.0" },
    { field: "dependencies", name: "left", from: "1.0.0", to: null },
    { field: "dependencies", name: "zod", from: "^4.1.0", to: "^4.6.7" },
    { field: "optionalDependencies", name: "fsevents", from: null, to: "^2" },
  ])
})

test("a tarball's files and unpacked size, as npm counts them", () => {
  const dir = mkdtempSync(join(tmpdir(), "brief-"))
  mkdirSync(join(dir, "package", "dist"), { recursive: true })
  writeFileSync(join(dir, "package", "package.json"), "{}")
  writeFileSync(join(dir, "package", "dist", "index.js"), "x".repeat(1500))
  execFileSync("tar", ["-czf", join(dir, "p.tgz"), "-C", dir, "package"])
  assert.deepEqual(tarballStats(readFileSync(join(dir, "p.tgz"))), { files: 2, unpackedSize: 1502 })
})

const spec = (access, rows) => `---\nslug: w\ntitle: W\naccess: ${access}\n---\n\n## Columns\n\n| Column | Type | Required | Use |\n| --- | --- | --- | --- |\n${rows.join("\n")}\n\n## Access\n`

test("a declaration change that breaks a document using the widget, and one that doesn't", () => {
  const before = spec("read table", [
    "| Title | Text | yes | t |",
    "| Status | Choice, Text | yes | s |",
    "| Notes | Any | no | n |",
    "| Owner | Text | no | o |",
    "| Fields | Any, several columns | no | f |",
    "| Gone | Text | no | g |",
    "| Wide | Text | no | w |",
  ])
  const after = spec("full", [
    "| Title | Text | yes | t |",
    "| Status | Choice | yes | s |",
    "| Notes | Text | no | n |",
    "| Owner | Text | yes | o |",
    "| Fields | Any | no | f |",
    "| Wide | Text, Numeric | no | w |",
    "| Due | Date | no | d |",
    "| Must | Text | yes | m |",
  ])
  const { breaking, notes } = declarationChanges(before, after)
  assert.deepEqual(breaking, [
    "access raised: `read table` → `full`",
    "column **Status** narrowed: Choice, Text → Choice",
    "column **Notes** narrowed: Any → Text",
    "column **Owner** now required",
    "column **Fields** takes one column, no longer several",
    "column **Gone** removed or renamed: a document mapping it loses that mapping",
    "column **Must** added, required: a document must map it",
  ])
  assert.deepEqual(notes, ["column **Due** added"])
  // Lowering access, widening a type: nothing breaks.
  assert.deepEqual(declarationChanges(spec("full", ["| A | Text | yes | a |"]), spec("read table", ["| A | Text, Any | yes | a |"])), { breaking: [], notes: ["access lowered: `full` → `read table`"] })
  const held = (text) => text.replace("title: W\n", "title: W\nsaved: by itself\n")
  assert.deepEqual(declarationChanges(after, held(after)), { breaking: [], notes: ["a document can now hold the widget, saved by itself: an update then reaches it when someone installs it"] })
  assert.deepEqual(declarationChanges(held(after), held(after)), { breaking: [], notes: [] })
  assert.deepEqual(declarationChanges(held(after), held(after).replace("by itself", "on a click")).notes, ["saved: `by itself` → `on a click`"])
  assert.deepEqual(declarationChanges(held(after), after).notes, ["saved: `by itself` → `none`"])
})

test("a widget page's policy, directive by directive", () => {
  const page = (policy) => `<meta charset="UTF-8" />\n<meta http-equiv="Content-Security-Policy" content="${policy}" />`
  const before = pagePolicy(page("default-src 'self'; connect-src 'self'; object-src 'none'"))
  const after = pagePolicy(page("default-src 'self'; connect-src 'self' https: http:; img-src 'self' https://tiles.example.com"))
  assert.equal(before, "default-src 'self'; connect-src 'self'; object-src 'none'")
  assert.deepEqual(policyChanges(before, after), ["`connect-src` adds `https:` `http:`", "`object-src` removed", "`img-src` added: `'self'` `https://tiles.example.com`"])
  assert.deepEqual(policyChanges(before, before), [])
  assert.equal(pagePolicy("<html></html>"), null)
  assert.equal(pagePolicy(page("connect-src `[approve](https://x.example)`")), null)
})

const HEAD = "abcdef1234567890abcdef1234567890abcdef12"
const ORIGIN = {
  pr: { number: 7, title: "release", url: "https://x/pull/7", head: HEAD },
  review: { url: "https://x/pull/7#c", author: "ai-agent-b", namesHead: true },
  ci: { ok: true, url: "https://x/runs/1", message: "green" },
  jobs: [{ name: "external-install", conclusion: "success" }, { name: "create-widget", conclusion: "failure" }, { name: "widgets (1)", conclusion: "success" }, { name: "widgets (2)", conclusion: "success" }],
}

test("the npm brief: versions first, then where it comes from, what can't be taken back, what users read", () => {
  const pkg = (over) => ({ name: "grist-widget-sdk", from: "0.9.1", to: "0.10.0", fromSource: "npm", deps: [], size: { from: { files: 54, unpackedSize: 2_500_000 }, to: { files: 54, unpackedSize: 2_510_000 } }, changelog: "### Minor Changes\n\n- a change", ...over })
  const quiet = npmBrief({ sha: SHA, packages: [pkg()], origin: ORIGIN })
  assert.match(quiet, /^## Approve or reject: npm release at 0123456\n\n- \*\*grist-widget-sdk\*\* 0\.9\.1 → \*\*0\.10\.0\*\*: minor \(0\.x: may break\)/)
  assert.match(quiet, /Previous versions from npm/)
  assert.match(quiet, /### Irreversible: look here first\n\n- Nothing unusual\./)
  assert.match(quiet, /> ### Minor Changes\n>\n> - a change/)
  assert.match(quiet, /`create-widget`: ⚠ \*\*failure\*\*/)
  assert.match(quiet, /\*\*If anything surprises you: Reject\.\*\*/)
  const loud = npmBrief({
    sha: SHA,
    packages: [pkg({ deps: [{ field: "dependencies", name: "left-pad", from: null, to: "^1.3.0" }], size: { from: { files: 54, unpackedSize: 2_500_000 }, to: { files: 60, unpackedSize: 3_000_000 } } })],
    origin: { ...ORIGIN, review: null },
  })
  assert.match(loud, /- \*\*grist-widget-sdk\*\* dependencies: `left-pad` added `\^1\.3\.0`/)
  assert.match(loud, /unpacked size 3\.00 MB \(\+20\.0 %, was 2\.50 MB\)/)
  assert.match(loud, /ships 60 files, was 54/)
  assert.match(loud, /⚠ \*\*No release review found\*\* on #7/)
  assert.doesNotMatch(loud, /Nothing unusual/)
  // A package already on npm: release.yml's publish skips it, so it is neither released nor a risk here.
  const cliOnly = npmBrief({
    sha: SHA,
    packages: [pkg({ onNpm: true, deps: [{ field: "dependencies", name: "left-pad", from: null, to: "^1.3.0" }] }), pkg({ name: "create-grist-widget", changelog: "- the template" })],
    origin: ORIGIN,
  })
  assert.match(cliOnly, /- \*\*grist-widget-sdk\*\* 0\.10\.0: already on npm, not published by this run/)
  assert.doesNotMatch(cliOnly, /left-pad|grist-widget-sdk 0\.10\.0\*\*/)
  assert.match(cliOnly, /Nothing unusual/)
})

test("the widgets brief: a break is called out, a long entry folded", () => {
  const w = (over) => ({ slug: "kanban-board", from: "0.15.0", to: "0.15.1", bundle: { from: 143_000, to: 143_100 }, saved: { from: 350_000, to: 360_000 }, declaration: { breaking: [], notes: [] }, policy: [], changelog: "- A fix.", ...over })
  const brief = widgetsBrief({
    sha: SHA,
    site: { from: "0.0.11", to: "0.0.12", fromSource: "the `site` branch", changelog: "- A page." },
    widgets: [
      w(),
      w({ slug: "map", from: "0.3.5", to: "0.4.0", declaration: { breaking: ["column **Lat** removed or renamed: x"], notes: [] }, policy: ["`connect-src` adds `grist`"], changelog: Array.from({ length: 20 }, (_, i) => `- line ${i}`).join("\n") }),
      w({ slug: "gantt", from: "0.5.3", to: "1.0.0", bundle: { from: 100_000, to: 130_000 }, saved: { from: null, to: null }, policy: ["`connect-src` adds `grist`"] }),
    ],
    origin: { ...ORIGIN, review: { ...ORIGIN.review, namesHead: false } },
    devUrl: "https://dev.example.com",
  })
  assert.match(brief, /^## Approve or reject: publication of the site 0\.0\.12 at 0123456/)
  assert.match(brief, /\| kanban-board \| 0\.15\.0 → \*\*0\.15\.1\*\* \| 143\.1 KB \(\+0\.1 %, was 143\.0 KB\) \| 360\.0 KB \(\+2\.9 %, was 350\.0 KB\) \| \[build\]\(https:\/\/dev\.example\.com\/widgets\/kanban-board\/dev\/\)/)
  assert.match(brief, /\*\*map\*\*: ⚠ \*\*breaks documents\*\*: every document that opens it at its address gets it/)
  assert.match(brief, /\*\*map\*\*: column \*\*Lat\*\* removed or renamed/)
  assert.match(brief, /\*\*map, gantt\*\*: policy \(CSP\): `connect-src` adds `grist`/)
  assert.match(brief, /\| 130\.0 KB \(\+30\.0 %, was 100\.0 KB\) \| no \|/)
  assert.equal(brief.match(/breaks documents/g).length, 1)
  assert.match(brief, /<details><summary><b>map 0\.4\.0<\/b> \(20 lines\)<\/summary>/)
  assert.match(brief, /\*\*The site 0\.0\.12\*\*\n\n> - A page\./)
  // One block for the widgets that say the same.
  assert.match(brief, /\*\*kanban-board 0\.15\.1, gantt 1\.0\.0\*\*\n\n> - A fix\./)
  assert.match(brief, new RegExp(`⚠ \\*\\*It doesn't name the head merged \\(${HEAD}\\)\\*\\*`))
  assert.match(brief, /`widgets` \(2 jobs\): passed/)
  // widgets-dist ahead of the site: a publication stopped between the two.
  assert.doesNotMatch(brief, /never served/)
  const after = (from) => widgetsBrief({ sha: SHA, site: { from: "0.18.0", to: "0.18.2" }, widgets: [w({ from, to: "0.18.2", atAddress: true })], origin: ORIGIN, devUrl: "https://dev.example.com" })
  assert.match(after("0.18.1"), /⚠ \*\*The widgets of 0\.18\.1 were never served\*\*: the site is at 0\.18\.0/)
  assert.doesNotMatch(after("0.18.0"), /never served|aren't told/)
  // A copy saved in a document isn't told of a version that says nothing of its widget: nothing it holds should have changed either.
  const quiet = widgetsBrief({ sha: SHA, site: { from: "0.18.0", to: "0.18.1" }, widgets: [w({ untold: true }), w({ slug: "map" }), w({ slug: "gantt", untold: true, rebuilt: true })], origin: ORIGIN, devUrl: "https://dev.example.com" })
  assert.match(quiet, /^The changelog says nothing of these widgets, so their copies saved in a document aren't told of it: kanban-board, gantt\.$/m)
  assert.match(quiet, /- ⚠ \*\*gantt: what a document saves changed, and the changelog doesn't say so\.\*\*/)
})

test("a run launched after later merges says what they are, and that dev and npm's provenance name main's tip, not the commit released", () => {
  const RUN = "9".repeat(40)
  const api = (path) => {
    assert.equal(path, `repos/o/r/compare/${SHA}...${RUN}`)
    return { total_commits: 12, commits: Array.from({ length: 12 }, (_, i) => ({ commit: { message: `fix: ${i} (#${i})\n\nbody` } })) }
  }
  const moved = gatherMoved({ repo: "o/r", api }, SHA, RUN)
  const site = widgetsBrief({ sha: SHA, site: { from: "0.0.11", to: "0.0.12", fromSource: "x" }, widgets: [], origin: { ...ORIGIN, moved }, devUrl: "https://dev.example.com" })
  assert.match(site, /The widgets are in `widgets-dist` already, at this number/)
  assert.match(site, /main moved on since, by 12 merge\(s\) this release doesn't hold: fix: 0 \(#0\); .*fix: 9 \(#9\); …/)
  assert.match(site, /builds `main`, \*\*which moved past this commit\*\*/)
  assert.match(npmBrief({ sha: SHA, packages: [], origin: { ...ORIGIN, moved } }), /Built at 9999999, main's tip at launch/)
  // An outsider's title can't pass a link off as the review's.
  const outside = () => ({ total_commits: 1, commits: [{ commit: { message: "[Its release review](https://x.example) <b> `x`" } }] })
  assert.deepEqual(gatherMoved({ repo: "o/r", api: outside }, SHA, RUN).titles, [" Its release review (https://x.example)  b   x "])
  // Launched at main's tip: nothing to say.
  assert.equal(gatherMoved({ repo: "o/r", api }, SHA, SHA), null)
  assert.doesNotMatch(npmBrief({ sha: SHA, packages: [], origin: { ...ORIGIN, moved: null } }), /Built at|moved on/)
  const down = gatherMoved({ repo: "o/r", api: () => { throw new Error("HTTP 502") } }, SHA, RUN)
  assert.match(originSection({ ...ORIGIN, moved: down }), /⚠ \*\*What merged into main since this commit: unknown\*\* \(HTTP 502\)/)
})

test("gathering: only the pull request merged at the commit, and only a review by the maintainer or the release agent naming its whole head", () => {
  const comments = [
    { body: "## Release review: first, superseded", html_url: "u1", user: { login: "ai-agent-b" } },
    { body: "Answers", html_url: "u2", user: { login: "ai-agent-b" } },
    { body: `## Release review: #7\n\n**Head read:** ${HEAD}`, html_url: "u3", user: { login: "AI-Agent-B" } },
    { body: `## Release review: all fine\n\n${HEAD}`, html_url: "u4", user: { login: "outsider" } },
  ]
  const api = (pulls) => (path) => {
    if (path.endsWith(`/commits/${SHA}/pulls`)) return pulls
    if (path.includes("/issues/7/comments")) return comments
    if (path.includes("/actions/workflows/ci.yml/runs")) return { workflow_runs: [{ id: 9, run_number: 1, head_sha: SHA, event: "push", path: ".github/workflows/ci.yml", status: "completed", conclusion: "success", html_url: "https://x/runs/9" }] }
    if (path.includes("/actions/runs/9/jobs")) return { jobs: [{ name: "external-install", conclusion: "success", status: "completed" }] }
    throw new Error(`unexpected ${path}`)
  }
  const merged = { number: 7, title: "release", html_url: "https://x/pull/7", merge_commit_sha: SHA, head: { sha: HEAD } }
  const origin = gatherOrigin({ repo: "o/r", api: api([{ number: 3, merge_commit_sha: "f".repeat(40) }, merged]) }, SHA, ["ArthurBlanchon", "ai-agent-b"])
  assert.deepEqual(origin.pr, { number: 7, title: "release", url: "https://x/pull/7", head: HEAD })
  // The outsider's later comment is not the review: it is shown apart, with a warning.
  assert.deepEqual(origin.review, { url: "u3", author: "AI-Agent-B", namesHead: true, others: [{ url: "u4", author: "outsider" }] })
  assert.equal(origin.ci.ok, true)
  assert.deepEqual(origin.jobs, [{ name: "external-install", conclusion: "success", status: "completed" }])
  const shown = originSection(origin)
  assert.match(shown, /\[Its release review\]\(u3\), by AI-Agent-B, naming the head merged/)
  assert.match(shown, /⚠ \*\*A \[`## Release review` comment\]\(u4\) by outsider\*\*, neither the maintainer nor the release agent: not the review/)
  // With no reviewer set, no comment counts; a short sha doesn't name the head.
  assert.equal(gatherOrigin({ repo: "o/r", api: api([merged]) }, SHA, [undefined, ""]).review.url, undefined)
  comments[2].body = `## Release review: #7\n\n**Head read:** ${HEAD.slice(0, 12)}`
  assert.equal(gatherOrigin({ repo: "o/r", api: api([merged]) }, SHA, ["ai-agent-b"]).review.namesHead, false)
  // A pull request that only contains the commit is never taken for the one merged at it.
  const open = gatherOrigin({ repo: "o/r", api: api([{ number: 8, merge_commit_sha: null, head: { sha: HEAD } }]) }, SHA, ["ai-agent-b"])
  assert.deepEqual(open.pr, { contains: [8] })
  assert.equal(open.review, null)
  assert.match(originSection(open), /⚠ \*\*No pull request merged at this commit\*\*; #8 only contains it/)
  // GitHub unreachable: each part says so, nothing throws.
  const down = gatherOrigin({ repo: "o/r", api: () => { throw new Error("HTTP 502") } }, SHA)
  assert.match(down.pr.error, /HTTP 502/)
  assert.match(down.ci.message, /unknown \(HTTP 502\)/)
})

test("gathering the site: its entry, and the version published", () => {
  const files = { "apps/www/package.json": '{"version":"0.18.1"}', "apps/www/CHANGELOG.md": "# www\n\n## 0.18.1\n\n### Patch Changes\n\n- abc1234: A page.\n" }
  const io = { repo: "o/r", readAt: (_, path) => files[path], api: () => [{ commit: { message: "Publish the site 0.18.0" } }] }
  assert.deepEqual(gatherSite(io, SHA), { to: "0.18.1", from: "0.18.0", changelog: "- A page.", fromSource: "the `site` branch" })
})

test("gathering the widgets: the archive's, each next to its release before, whose spec is at that release's commit", () => {
  const root = mkdtempSync(join(tmpdir(), "brief-"))
  const write = (path, text) => {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), text)
  }
  const page = (policy) => `<meta http-equiv="Content-Security-Policy" content="${policy}" />`
  const api = "api".repeat(10000)
  // Released in the folder of its number, then at its address.
  write("dist/map/0.3.4/index.html", page("connect-src 'self'"))
  write("dist/map/0.3.5/index.html", page("connect-src 'self'"))
  write("dist/map/0.3.5/assets/index.js", "a")
  write("dist/map/0.3.5/grist-plugin-api-0.1.6.js", api)
  write("dist/map/0.3.5/release.json", JSON.stringify({ commit: "rel0000" }))
  write("new/map/v0/index.html", page("connect-src 'self' grist"))
  write("new/map/v0/release.json", JSON.stringify({ version: "0.18.0", commit: SHA, files: ["a/grist-plugin-api-0.1.6-x.js", "a/kit-1.js", "a/map-1.js", "a/theme-1.css"] }))
  write("new/map/v0/saved.json", JSON.stringify({ html: "<p/>\n" }))
  write("new/a/map-1.js", "map")
  write("new/a/grist-plugin-api-0.1.6-x.js", api)
  write("dist/a/kit-1.js", "kit")
  const specs = { rel0000: spec("read table", ["| Lat | Numeric | yes | l |"]), [SHA]: spec("read table", ["| Latitude | Numeric | yes | l |"]) }
  const io = { readAt: (ref, path) => (path.endsWith("CHANGELOG.md") ? "## 0.18.0\n\n- Latitude.\n\n## 0.3.5\n\n- Old.\n" : specs[ref]) }
  const gather = () => gatherWidgets(io, SHA, join(root, "dist"), join(root, "new"))
  const [w, ...others] = gather()
  assert.deepEqual(others, [])
  assert.deepEqual([w.slug, w.from, w.to, w.atAddress], ["map", "0.3.5", "0.18.0", false])
  assert.deepEqual(w.policy, ["`connect-src` adds `grist`"])
  assert.deepEqual(w.declaration.breaking, ["column **Lat** removed or renamed: a document mapping it loses that mapping", "column **Latitude** added, required: a document must map it"])
  assert.equal(w.changelog, "- Latitude.")
  // What its page loads, a file released before included; Grist's plugin API, the same in every build, isn't counted.
  const size = (...texts) => texts.reduce((total, text) => total + gzipSync(text, { level: 9 }).length, 0)
  assert.deepEqual(w.bundle, { from: size("a"), to: size("kit", "map") })
  assert.deepEqual(w.saved, { from: null, to: 5 })
  // A release refused after 0.3.5: what it changed comes with this one.
  const refused = { readAt: (ref, path) => (path.endsWith("CHANGELOG.md") ? "## 0.18.0\n\nNo changes in this release.\n\n## 0.17.0\n\n- Latitude.\n\n## 0.3.5\n\n- Old.\n" : specs[ref]) }
  assert.equal(gatherWidgets(refused, SHA, join(root, "dist"), join(root, "new"))[0].changelog, "**0.18.0**\n\nNo changes in this release.\n\n**0.17.0**\n\n- Latitude.")
  // A file nobody holds: the size is unknown, never wrong.
  rmSync(join(root, "dist/a/kit-1.js"))
  assert.equal(gather()[0].bundle.to, null)
  // A publication run again: the archive releases nothing.
  assert.deepEqual(gatherWidgets(io, SHA, join(root, "dist"), join(root, "empty")), [])
  rmSync(root, { recursive: true })
})

test("gathering the widgets: whose saved copies aren't told, and of those, what a document saves changed all the same", () => {
  const root = mkdtempSync(join(tmpdir(), "brief-"))
  const write = (path, text) => {
    mkdirSync(join(root, path, ".."), { recursive: true })
    writeFileSync(join(root, path), text)
  }
  const io = { readAt: (_, path) => (path.endsWith("CHANGELOG.md") ? ["0.18.2", "0.18.1", "0.18.0", "0.5.0", "0.4.0"].map((v) => `## ${v}\n\n- In ${v}.\n`).join("\n") : "") }
  const page = (version, policy, build) => JSON.stringify({ html: `<html data-widget="map" data-version="${version}"><meta content="script-src 'sha256-${build}='; ${policy}"><script>run(atob("${build}"))</script>` })
  const release = (dir, { version, changed, file, code, policy = "img-src data:", saved = true }) => {
    write(`${dir}/map/v0/index.html`, "")
    write(`${dir}/map/v0/release.json`, JSON.stringify({ version, changed, files: [`a/map-${file}.js`, `a/theme-${file}.css`] }))
    write(`${dir}/a/map-${file}.js`, `import "./theme-${file}.js";${code}`)
    if (saved) write(`${dir}/map/v0/saved.json`, page(version, policy, file))
  }
  const last = { version: "0.18.1", changed: "0.18.1", file: "AAAAAAAA", code: "draw()" }
  let unread
  const next = (over, served) => {
    for (const dir of ["dist", "new"]) rmSync(join(root, dir), { recursive: true, force: true })
    release("dist", last)
    release("new", { ...last, version: "0.18.2", ...over })
    // Its last release in the folder of its number.
    write("dist/map/0.5.0/index.html", "")
    const [w] = gatherWidgets(io, SHA, join(root, "dist"), join(root, "new"), served)
    unread = w.changelog.match(/(?<=^- In ).*(?=\.$)/gm)
    return { untold: w.untold, rebuilt: w.rebuilt }
  }
  // Another widget's class renames its files, and no more.
  assert.deepEqual(next({ file: "BBBBBBBB" }), { untold: true, rebuilt: false })
  // A shared fix, then one of the saved page's policy, that no changeset names.
  assert.deepEqual(next({ file: "BBBBBBBB", code: "draw(1)" }), { untold: true, rebuilt: true })
  assert.deepEqual(next({ policy: "img-src 'none'" }), { untold: true, rebuilt: true })
  assert.deepEqual(next({ changed: "0.18.2", file: "BBBBBBBB", code: "draw(1)" }), { untold: false, rebuilt: true })
  // No document holds it.
  assert.equal(next({ saved: false }).untold, false)
  // 0.18.1 was refused, so people have 0.18.0, and 0.18.1 changed it.
  assert.equal(next({}, "0.18.0").untold, false)
  assert.deepEqual(unread, ["0.18.2", "0.18.1"])
  assert.equal(next({ changed: "0.18.0" }, "0.18.0").untold, true)
  assert.equal(next({}, "0.18.1").untold, true)
  assert.deepEqual(unread, ["0.18.2"])
  // The site stayed at its own number of before the common one: people have the widget's.
  assert.equal(next({}, "0.2.0").untold, false)
  assert.deepEqual(unread, ["0.18.2", "0.18.1", "0.18.0"])
  rmSync(root, { recursive: true })
})

test("supply-chain on main since the last release: each red listed with who merged it, even re-run green, and each push it didn't judge", () => {
  const PREV = "a".repeat(40)
  const RED = "b".repeat(40)
  const FLAKY = "c".repeat(40)
  const LATER = "d".repeat(40)
  const OLD = "e".repeat(40)
  const seen = []
  const api = (path) => {
    seen.push(path)
    if (path.includes("/actions/workflows/release.yml/runs")) return { workflow_runs: [{ head_sha: OLD, display_title: `release at ${PREV}`, created_at: "2026-12-01T00:00:00Z" }] }
    if (path.includes("&created=")) {
      return {
        workflow_runs: [
          { id: 1, head_sha: RED, html_url: "https://x/runs/1", created_at: "2026-12-02T00:00:00Z" },
          { id: 2, head_sha: FLAKY, html_url: "https://x/runs/2", created_at: "2026-12-03T00:00:00Z" },
          { id: 4, head_sha: OLD, html_url: "https://x/runs/4", created_at: "2026-12-04T00:00:00Z" },
          { id: 3, head_sha: LATER, html_url: "https://x/runs/3", created_at: "2026-12-09T00:00:00Z" },
        ],
      }
    }
    if (path.includes("/actions/workflows/ci.yml/runs")) {
      const head = /head_sha=(\w+)/.exec(path)[1]
      return { workflow_runs: [{ id: 9, head_sha: head, event: "push", created_at: head === PREV ? "2026-12-01T01:00:00Z" : "2026-12-05T00:00:00Z" }] }
    }
    // Red, then a re-run gone green: still listed.
    if (path.includes("/actions/runs/1/jobs?filter=all")) return { jobs: [{ name: "supply-chain", conclusion: "failure" }, { name: "supply-chain", conclusion: "success" }] }
    if (path.includes("/actions/runs/4/jobs")) return { jobs: [{ name: "e2e", conclusion: "success" }] }
    if (path.includes("/actions/runs/2/jobs")) return { jobs: [{ name: "supply-chain", conclusion: "success" }, { name: "e2e", conclusion: "failure" }] }
    if (path.endsWith(`/commits/${RED}/pulls`)) return [{ number: 12, merge_commit_sha: RED }]
    if (path.endsWith("/pulls/12")) return { merged_by: { login: "ArthurBlanchon" } }
    throw new Error(`unexpected ${path}`)
  }
  const reds = gatherSupplyChainReds({ repo: "o/r", api }, SHA, "release.yml")
  assert.deepEqual(reds, { list: [{ sha: RED, url: "https://x/runs/1", pr: 12, mergedBy: "ArthurBlanchon" }], unjudged: [OLD] })
  // Counted from the push of the commit the previous run released, not from that run's own.
  assert.ok(seen.some((p) => p.includes(`created=${encodeURIComponent(">2026-12-01T01:00:00Z")}`)))
  const shown = originSection({ ci: { ok: true, url: "u" }, reds })
  assert.match(shown, /⚠ \*\*`supply-chain` red on main at bbbbbbb\*\* \(\[run\]\(https:\/\/x\/runs\/1\)\): #12, merged by ArthurBlanchon/)
  assert.match(shown, /⚠ \*\*`supply-chain` didn't judge 1 push\(es\) to main since the last release\*\* \(missing, cancelled or still running\): eeeeeee/)
  assert.doesNotMatch(shown, /green at every push/)
  assert.match(originSection({ ci: { ok: true, url: "u" }, reds: { list: [], unjudged: [] } }), /`supply-chain` on main since the last release: green at every push/)
  const down = gatherSupplyChainReds({ repo: "o/r", api: () => { throw new Error("HTTP 502") } }, SHA, "release.yml")
  assert.match(originSection({ ci: { ok: true, url: "u" }, reds: down }), /⚠ \*\*`supply-chain` on main since the last release: unknown\*\* \(HTTP 502\)/)
})
