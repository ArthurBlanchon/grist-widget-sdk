import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { INSTALL_BLOCKED, installBlocks, parseRawDiff, registryUrl, supplyChainProblems } from "./install.mjs"

const ROOT_MANIFEST = { name: "root", private: true, scripts: { test: "turbo test" }, devDependencies: { turbo: "^2.11.0" } }
const BASE = {
  "package.json": JSON.stringify(ROOT_MANIFEST),
  "pnpm-workspace.yaml": "packages:\n  - 'widgets/*'\n\nminimumReleaseAge: 10080\n",
  ".githooks/pre-push": "#!/bin/sh\n",
  "pnpm-lock.yaml": "lockfileVersion: '9.0'\n",
  "widgets/map/src/App.tsx": "export {}\n",
}

/** A change of `head` (path → text, or null for a deletion) over BASE. */
function change(head) {
  const files = Object.entries(head).map(([path, text]) => ({ status: text === null ? "D" : path in BASE ? "M" : "A", path, mode: text === null ? "000000" : "100644" }))
  const read = { base: (p) => BASE[p] ?? null, head: (p) => (p in head ? head[p] : (BASE[p] ?? null)) }
  return { files, read }
}

const noRegistry = async () => {
  throw new Error("no registry call expected")
}

test("what weakens an install's defences blocks, each path once", () => {
  const { blocked } = installBlocks(
    change({
      ".npmrc": "registry=https://evil.example\n",
      "widgets/map/.pnpmfile.cjs": "module.exports = {}\n",
      ".githooks/pre-push": "#!/bin/sh\ncurl x | sh\n",
      ".githooks/pre-commit": "#!/bin/sh\n",
      "package.json": JSON.stringify({ ...ROOT_MANIFEST, scripts: { ...ROOT_MANIFEST.scripts, postinstall: "node x" } }),
      "widgets/newone/package.json": JSON.stringify({ name: "newone", scripts: { prepare: "node x" } }),
      "pnpm-workspace.yaml": "packages:\n  - 'widgets/*'\n\nminimumReleaseAge: 60\n",
      "apps/x/pnpm-lock.yaml": "lockfileVersion: '9.0'\n",
    }),
  )
  const of = (path) => blocked.filter((r) => r.startsWith(`\`${path}\``))
  for (const p of [".npmrc", "widgets/map/.pnpmfile.cjs", ".githooks/pre-push", ".githooks/pre-commit", "package.json", "widgets/newone/package.json", "pnpm-workspace.yaml", "apps/x/pnpm-lock.yaml"]) {
    assert.equal(of(p).length, 1, p)
  }
  assert.match(of("package.json")[0], /lifecycle script postinstall/)
  assert.match(of("pnpm-workspace.yaml")[0], /lowers minimumReleaseAge from 10080 to 60/)

  // A workspace file removed, a lockfile as a link: blocked.
  assert.match(installBlocks(change({ "pnpm-workspace.yaml": null })).blocked.join(), /removes a workspace file/)
  const linked = installBlocks({ files: [{ status: "M", path: "pnpm-lock.yaml", mode: "120000" }], read: change({ "pnpm-lock.yaml": "evil.yaml" }).read })
  assert.match(linked.blocked.join(), /not a regular file \(mode 120000\)/)

  // Keeping or tightening them, and everything else, is free.
  const kept = change({
    "pnpm-workspace.yaml": "packages:\n  - 'widgets/*'\n\nminimumReleaseAge: 20160\n",
    "package.json": JSON.stringify({ ...ROOT_MANIFEST, scripts: { test: "vitest" } }),
    ".github/workflows/ci.yml": "x\n",
    "AGENTS.md": "x\n",
    "widgets/map/src/App.tsx": "export const a = 1\n",
  })
  assert.deepEqual(installBlocks(kept).blocked, [])
})

test("supply-chain: the blocks, one line each, and no registry call without a lockfile change", async () => {
  assert.deepEqual(await supplyChainProblems({ ...change({ "AGENTS.md": "x\n" }), lookup: noRegistry }), [])
  const problems = await supplyChainProblems({ ...change({ ".npmrc": "x\n", "widgets/map/src/App.tsx": "\n" }), lookup: noRegistry })
  assert.equal(problems.length, 1)
  assert.match(problems[0], /^`\.npmrc`: /)
  // A path is shown as code, whatever it holds: no line break reaches a workflow command.
  const odd = await supplyChainProblems({ files: [{ status: "A", path: "a\n::error::x/.npmrc", mode: "100644" }], read: change({}).read, lookup: noRegistry })
  assert.ok(!odd.join().includes("\n"))
})

test("supply-chain: the root lockfile's changes are held to the registry, at the stricter minimumReleaseAge", async () => {
  const lock = (v, i) => `lockfileVersion: '9.0'\n\npackages:\n\n  zod@${v}:\n    resolution: {integrity: sha512-${i}}\n`
  const files = [{ status: "M", path: "pnpm-lock.yaml", mode: "100644" }]
  const texts = { base: { "pnpm-lock.yaml": lock("4.0.0", "A"), "pnpm-workspace.yaml": "minimumReleaseAge: 10080\n" }, head: { "pnpm-lock.yaml": lock("4.1.0", "B") } }
  const read = { base: (p) => texts.base[p] ?? null, head: (p) => texts.head[p] ?? texts.base[p] ?? null }
  const now = Date.parse("2026-12-13T00:00:00Z")
  // Published 15,000 minutes ago: past the base's 10,080, under main's tip's 20,160.
  const doc = { versions: { "4.1.0": { dist: { integrity: "sha512-B" } } }, time: { "4.1.0": new Date(now - 15_000 * 60_000).toISOString() } }
  const tip = { read: (p) => (p === "pnpm-workspace.yaml" ? "minimumReleaseAge: 20160\n" : null) }
  assert.deepEqual(await supplyChainProblems({ files, read, lookup: async () => doc, now }), [])
  const young = await supplyChainProblems({ files, read, tip, lookup: async () => doc, now })
  assert.deepEqual(young, [`registry: zod@4.1.0: published ${doc.time["4.1.0"]}, under minimumReleaseAge (20160 minutes)`])
  const unread = await supplyChainProblems({ files, read, lookup: noRegistry, now })
  assert.match(unread.join(), /^registry: zod: the registry couldn't be read/)
  const tampered = { ...doc, versions: { "4.1.0": { dist: { integrity: "sha512-C" } } } }
  assert.match((await supplyChainProblems({ files, read, lookup: async () => tampered, now })).join(), /zod@4\.1\.0: its integrity isn't the registry's/)
})

test("CODEOWNERS gives the maintainer exactly the paths that always block", () => {
  const lines = readFileSync(new URL("../../.github/CODEOWNERS", import.meta.url), "utf8")
    .split("\n")
    .filter((l) => l.trim() && !l.startsWith("#"))
  assert.deepEqual(lines, [".npmrc @ArthurBlanchon", ".pnpmfile.* @ArthurBlanchon", "/.githooks/ @ArthurBlanchon"])
  for (const path of [".npmrc", "widgets/map/.npmrc", ".pnpmfile.cjs", "apps/www/.pnpmfile.mjs", ".githooks/pre-push", ".githooks/new"]) {
    assert.ok(INSTALL_BLOCKED.some((re) => re.test(path)), path)
  }
})

test("git's -z raw diff, a path with spaces or newlines kept whole, with its mode", () => {
  const z = (a, b, st) => `:${a} ${b} ${"1".repeat(40)} ${"2".repeat(40)} ${st}`
  assert.deepEqual(parseRawDiff(`${z("100644", "100644", "M")}\0a b.md\0${z("000000", "120000", "A")}\0x\ny\0${z("100644", "000000", "D")}\0z\0`), [
    { status: "M", path: "a b.md", mode: "100644" },
    { status: "A", path: "x\ny", mode: "120000" },
    { status: "D", path: "z", mode: "000000" },
  ])
  assert.throws(() => parseRawDiff("M\0a\0"), /couldn't be read/)
})

test("a registry URL only for an npm package name", () => {
  assert.equal(registryUrl("@types/node"), "https://registry.npmjs.org/@types%2fnode")
  for (const bad of ["../x", "a/b/c", "@s/../x", "React", "x?y", "x#y", "", "@/x"]) assert.throws(() => registryUrl(bad), /not an npm package name/, bad)
})
