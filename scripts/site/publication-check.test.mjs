import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { test } from "node:test"

import { archiveProblems, isAbove, publicationProblems } from "./publication-check.mjs"

function archive(files) {
  const dir = mkdtempSync(join(tmpdir(), "publication-"))
  for (const [path, text] of Object.entries(files)) {
    if (text === undefined) continue
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), text)
  }
  return dir
}

const GOOD = {
  "docs/index.html": "<p>",
  "docs/.nojekyll": "",
  "docs/_headers": "/*\n",
  "docs/widgets/map/v1/index.html": "<p>",
  "root/index.html": "<p>",
  "root/_headers": "/*\n",
  "root/widgets/map/v1/index.html": "<p>",
}

test("a site archive holds docs/ and root/, each with its index.html and its own _headers only", () => {
  assert.deepEqual(archiveProblems(archive(GOOD)), [])
  assert.match(archiveProblems(archive({ ...GOOD, "functions/x.js": "" })).join(), /expected docs and root only/)
  assert.match(archiveProblems(archive({ "root/index.html": "<p>" })).join(), /expected docs and root only/)
  assert.match(archiveProblems(archive({ ...GOOD, "root/index.html": undefined, "root/a.html": "" })).join(), /root\/index\.html: missing|expected/)
  assert.match(archiveProblems(archive({ ...GOOD, "root/widgets/map/v1/_headers": "" })).join(), /root\/widgets\/map\/v1\/_headers: a routing file/)
  assert.match(archiveProblems(archive({ ...GOOD, "root/_redirects": "" })).join(), /root\/_redirects: a routing file/)
  // A build that lost SITE_TARGET=production is dev's: never indexed.
  assert.match(archiveProblems(archive({ ...GOOD, "root/_headers": "/*\n  X-Robots-Tag: noindex\n" })).join(), /root\/_headers: asks not to be indexed/)
  assert.match(archiveProblems(archive({ ...GOOD, "docs/_worker.js/index.js": "" })).join(), /docs\/_worker\.js: a routing file/)
  assert.match(archiveProblems(archive({ ...GOOD, "root/functions/x.js": "" })).join(), /root\/functions: a functions\/ directory/)
  const linked = archive(GOOD)
  symlinkSync("/etc/passwd", join(linked, "root", "leak.txt"))
  assert.match(archiveProblems(linked).join(), /root\/leak\.txt: not a regular file/)
})

/** A first-parent line, newest first: each commit's site version and tree. */
function history(line) {
  const byId = Object.fromEntries(line.map((c) => [c.id, c]))
  return {
    version: (rev) => byId[rev]?.version ?? null,
    tree: (rev) => byId[rev]?.tree ?? null,
    touching: (rev) => {
      const from = line.findIndex((c) => c.id === rev)
      return line.slice(from).filter((c, i, all) => i === all.length - 1 || c.version !== all[i + 1].version).map((c) => c.id)
    },
  }
}

test("a publication is built from the commit that raised the site's version, or the same tree", () => {
  const line = [
    { id: "c3", version: "0.1.0", tree: "t3" },
    { id: "c2", version: "0.1.0", tree: "t2" },
    { id: "c1", version: "0.0.9", tree: "t1" },
  ]
  // c2 raised it; c3 moved the tree since.
  assert.deepEqual(publicationProblems(history(line), "c2"), { version: "0.1.0", problems: [] })
  const later = publicationProblems(history(line), "c3")
  assert.equal(later.version, "0.1.0")
  assert.match(later.problems.join(), /site 0\.1\.0: first declared by c2, and the tree changed since/)
  // The same tree (a revert of what came between) publishes.
  assert.deepEqual(publicationProblems(history([{ id: "c3", version: "0.1.0", tree: "t2" }, ...line.slice(1)]), "c3").problems, [])
  // No version the check can read.
  assert.match(publicationProblems(history([{ id: "c1", version: "next", tree: "t" }]), "c1").problems.join(), /no x\.y\.z version/)
})

test("a lowered site version (a refused publication reverted) publishes nothing", () => {
  assert.equal(isAbove("0.0.11", "0.0.10"), true)
  assert.equal(isAbove("0.1.0", "0.0.99"), true)
  assert.equal(isAbove("0.0.10", "0.0.11"), false)
  assert.equal(isAbove("1.0.0", "1.0.0"), false)
  const line = [
    { id: "c3", version: "0.0.10", tree: "t3" },
    { id: "c2", version: "0.0.11", tree: "t2" },
    { id: "c1", version: "0.0.10", tree: "t1" },
  ]
  assert.match(publicationProblems(history(line), "c3").problems.join(), /site 0\.0\.10: not above the version declared before it \(0\.0\.11\)/)
  // Raised again above it: a publication.
  assert.deepEqual(publicationProblems(history([{ id: "c4", version: "0.0.12", tree: "t4" }, ...line]), "c4").problems, [])
})
